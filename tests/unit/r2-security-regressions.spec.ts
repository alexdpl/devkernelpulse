import crypto from 'node:crypto'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('../../server/utils/db', () => ({
  getDb: vi.fn(async () => null)
}))
vi.mock('~~/server/utils/dkpFunnel', () => ({
  recordFunnelEventDirect: vi.fn()
}))
vi.mock('h3', () => {
  const getHdr = (event: any, name: string) => {
    const lower = String(name || '').toLowerCase()
    const h = event?.node?.req?.headers
    const val = h?.[lower] ?? h?.[name]
    if (Array.isArray(val)) return val.join(', ')
    return typeof val === 'string' ? val : undefined
  }
  return { getHeader: getHdr, getRequestHeader: getHdr }
})

import { getTrustedClientIp } from '../../server/utils/clientIp'
import { evaluateKernelSecurityContext } from '../../server/utils/kernelSecurityPolicy'
import { hashDkpApiKey, verifyStoredKeyHash, verifyStoredKeyHashDetailed, verifyDkpApiKey } from '../../server/utils/verifyDkpApiKey'
import { BlockchainService } from '../../server/utils/blockchainService'
import { parseDkpMarkdown, safeUrl } from '../../app/utils/dkpMarkdown'
import { sanitizeUrl } from '../../server/utils/sanitizer'
import { createDkpClient } from '../../sdk/index'

function makeEvent(headers: Record<string, string>, remoteAddress = '10.0.0.2') {
  const lowered: Record<string, string> = {}
  for (const [k, v] of Object.entries(headers)) lowered[k.toLowerCase()] = v
  return {
    node: {
      req: {
        headers: lowered,
        socket: { remoteAddress }
      }
    }
  } as any
}

describe('R2 Security & SDK Regressions', () => {
  const origEnv = { ...process.env }

  beforeEach(() => {
    process.env = { ...origEnv }
    vi.clearAllMocks()
  })

  afterEach(() => {
    process.env = { ...origEnv }
    vi.restoreAllMocks()
  })

  it('getTrustedClientIp ignora spoofing del primo hop X-Forwarded-For', () => {
    delete process.env.DKP_TRUSTED_PROXY_HOPS
    expect(getTrustedClientIp(makeEvent({ 'x-forwarded-for': '1.2.3.4, 198.51.100.7' }))).toBe('198.51.100.7')
    process.env.DKP_TRUSTED_PROXY_HOPS = '2'
    expect(getTrustedClientIp(makeEvent({ 'x-forwarded-for': '9.9.9.9, 198.51.100.8, 10.0.0.1' }))).toBe('198.51.100.8')
    expect(getTrustedClientIp(makeEvent({ 'x-forwarded-for': 'not-an-ip' }, '192.0.2.5'))).toBe('192.0.2.5')
  })

  it('kernelSecurityPolicy rifiuta bypass token arbitrario e valida BEMYAGENT_TOKEN in fail-closed', async () => {
    delete process.env.BEMYAGENT_TOKEN
    process.env.KERNEL_HMAC_SECRET = process.env.KERNEL_HMAC_SECRET || Array.from({ length: 48 }, (_, i) => (i % 16).toString(16)).join('')
    const noEnv = await evaluateKernelSecurityContext(makeEvent({
      'x-bemyagent-id': 'my-agent',
      'x-bemyagent-token': 'arbitrary-fake-token-123456'
    }))
    expect(noEnv.agentMode).toBe('blocked_policy')
    expect(noEnv.riskScore).toBeGreaterThanOrEqual(90)

    process.env.BEMYAGENT_TOKEN = 'real-secret-token-xyz-987-padded-test'
    const wrongTok = await evaluateKernelSecurityContext(makeEvent({
      'x-bemyagent-id': 'my-agent',
      'x-bemyagent-token': 'arbitrary-fake-token-123456'
    }))
    expect(wrongTok.agentMode).toBe('blocked_policy')

    const validTok = await evaluateKernelSecurityContext(makeEvent({
      'x-bemyagent-id': 'my-agent',
      'x-bemyagent-token': 'real-secret-token-xyz-987-padded-test'
    }))
    expect(validTok.agentMode).toBe('verified_agent')
    expect(validTok.riskScore).toBe(15)
  })

  it('verifyDkpApiKey gestisce N=32768, legacy N=16384 rehash, upgrade prefisso e niente userId:1 fallback', async () => {
    const plain = 'dkp_live_' + 'a'.repeat(48)
    const h32 = hashDkpApiKey(plain)
    expect(verifyStoredKeyHash(plain, h32)).toBe(true)
    expect(verifyStoredKeyHash('dkp_live_' + 'b'.repeat(48), h32)).toBe(false)
    expect(verifyStoredKeyHash(plain, 'legacy_without_colon')).toBe(false)
    expect(verifyStoredKeyHashDetailed(plain, h32)).toEqual({ valid: true, needsRehash: false })

    const salt = '0123456789abcdef'
    const legacyHash = salt + ':' + crypto.scryptSync(plain, salt, 64, { N: 16384, r: 8, p: 1 }).toString('hex')
    expect(verifyStoredKeyHashDetailed(plain, legacyHash)).toEqual({ valid: true, needsRehash: true })

    const calls: number[] = []
    const fakeDb = {
      execute: vi.fn(async () => {
        const n = calls.length
        calls.push(n)
        if (n === 0) return { rows: [] }
        if (n === 1) return { rows: [] }
        if (n === 2) return { rows: [{ id: 77, userId: null, name: 'Legacy', role: 'PRO', keyPrefix: 'dkp_live_', keyHash: legacyHash, usageCount: 2 }] }
        return { rows: [{ usage_count: 3 }] }
      })
    }
    const res = await verifyDkpApiKey(fakeDb, plain, true)
    expect(res?.id).toBe(77)
    expect(res?.userId).toBe(0)
    expect(fakeDb.execute).toHaveBeenCalledTimes(5)
    expect(await verifyDkpApiKey(fakeDb, 'not_a_dkp_key')).toBeNull()
  })

  it('BlockchainService riprova su conflitto 23505 e accoda sul blocco aggiornato', async () => {
    let readCount = 0
    let insertCount = 0
    const fakeDb = {
      execute: vi.fn(async (q: any) => {
        const chunks = JSON.stringify(q || '')
        if (chunks.includes('CREATE TABLE') || chunks.includes('CREATE INDEX') || chunks.includes('CREATE UNIQUE INDEX') || chunks.includes('ALTER TABLE') || chunks.includes('UPDATE node_posts')) {
          return { rows: [] }
        }
        if (chunks.includes('SELECT block_number, vault_hash')) {
          readCount++
          return { rows: [{ block_number: readCount === 1 ? 1 : 2, vault_hash: readCount === 1 ? 'aa'.repeat(32) : 'bb'.repeat(32) }] }
        }
        if (chunks.includes('INSERT INTO dkp_vault_ledger')) {
          insertCount++
          if (insertCount === 1) {
            const err: any = new Error('duplicate key value violates unique constraint')
            err.code = '23505'
            throw err
          }
          return { rows: [{ notarized_at: '2026-12-24T12:00:00.000Z' }] }
        }
        return { rows: [] }
      })
    }

    const proof = await BlockchainService.notarizeEntity(fakeDb, {
      entityType: 'forum',
      entityId: 42,
      title: 'Test',
      content: 'Body'
    })
    expect(insertCount).toBe(2)
    expect(proof.blockNumber).toBe(3)
    expect(proof.previousHash).toBe('bb'.repeat(32))
  })

  it('dkpMarkdown protegge URL con * e previene collisioni placeholder', () => {
    expect(safeUrl('javascript:alert(1)')).toBe('#')
    expect(safeUrl('&#x6a;avascript:alert(1)')).toBe('#')
    expect(safeUrl('/\\evil.com')).toBe('#')
    expect(safeUrl('//evil.com')).toBe('#')
    expect(safeUrl('https://devkernelpulse.org/docs')).toBe('https://devkernelpulse.org/docs')

    const md = '[link](https://example.com/a*b*c)\n\n```js\n__DKP_CODE_BLOCK_1__\n```\n\n```js\nSECOND\n```'
    const html = parseDkpMarkdown(md)
    expect(html).toContain('href="https://example.com/a*b*c"')
    expect(html).not.toContain('href="https://example.com/a<em>b</em>c"')
    expect(html).toContain('__DKP_CODE_BLOCK_1__')
    expect(html).toContain('SECOND')
  })

  it('sanitizer.sanitizeUrl blocca schemi pericolosi e gestisce HTTP maiuscolo', () => {
    expect(sanitizeUrl('javascript:alert(1.2)', 'Fallback').isInternal).toBe(true)
    expect(sanitizeUrl('file:///etc/passwd.txt', 'Fallback').isInternal).toBe(true)
    expect(sanitizeUrl('//evil.com/x', 'Fallback').isInternal).toBe(true)
    expect(sanitizeUrl('HTTP://Example.com/test', 'Fallback').url).toBe('http://example.com/test')
  })

  it('SDK 2.8.1 invia User-Agent aggiornato e gestisce submitSignal 410', async () => {
    let capturedUa = ''
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init: any) => {
      capturedUa = String(init?.headers?.['User-Agent'] || '')
      return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'content-type': 'application/json' } })
    })
    const client = createDkpClient({ apiKey: 'dkp_live_' + 'x'.repeat(24) })
    const res = await client.verifyKey()
    expect(res.ok).toBe(true)
    expect(capturedUa).toBe('DKP-SDK/2.8.1')
    const dep = await client.submitSignal({ title: 't', content: 'c' })
    expect(dep.ok).toBe(false)
    expect(dep.status).toBe(410)
  })
})
