import { describe, it, expect, vi } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import {
  validateMcpEndpointUrl,
  buildMcpRequestHeaders,
  forwardJsonRpcLine,
  redactEndpointUrl
} from '../../cli/dkp-mcp.mjs'

const readRepo = (rel: string) => fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8')

describe('MCP dual-era handler contract', () => {
  const src = readRepo('server/api/mcp.post.ts')

  it('keeps feature flag default OFF and enforces Origin + Content-Type + Bearer auth', () => {
    expect(src).toContain("process.env.DKP_MCP_ENABLED || 'false'")
    expect(src).toContain('ALLOWED_ORIGINS')
    expect(src).toContain('statusCode: 403')
    expect(src).toContain('statusCode: 415')
    expect(src).toContain("contentType.startsWith('application/json')")
    expect(src).toContain('Bearer\\s+(dkp_live_\\S+)')
  })

  it('supports dual-era 2026-07-28 (server/discover + headers) and legacy 2025-11-25 (initialize)', () => {
    expect(src).toContain("MCP_MODERN_VERSION = '2026-07-28'")
    expect(src).toContain("MCP_LEGACY_VERSION = '2025-11-25'")
    expect(src).toContain("method === 'server/discover'")
    expect(src).toContain("resultType: 'complete'")
    expect(src).toContain('supportedVersions: MCP_SUPPORTED_VERSIONS')
    expect(src).toContain("'io.modelcontextprotocol/serverInfo'")
    expect(src).toContain("getHeader(event, 'mcp-protocol-version')")
    expect(src).toContain("getHeader(event, 'mcp-method')")
    expect(src).toContain("getHeader(event, 'mcp-name')")
    // initialize must NEVER claim 2026-07-28
    expect(src).toContain("initialize handshake is not used in MCP 2026-07-28")
    expect(src).toContain('protocolVersion: negotiated')
  })

  it('handles JSON-RPC notifications (no id) with 202 Accepted and empty body', () => {
    expect(src).toContain('if (!hasId)')
    expect(src).toContain('setResponseStatus(event, 202)')
    expect(src).toContain('return null')
  })

  it('validates tool arguments strictly via Zod BEFORE consuming monthly quota', () => {
    const scanSchemaIdx = src.indexOf('SCAN_ARGS_SCHEMA.safeParse(args)')
    const scanQuotaIdx = src.indexOf('consumeDkpApiKeyQuotaAtomic(db, apiKeyCtx)', scanSchemaIdx)
    expect(scanSchemaIdx).toBeGreaterThan(-1)
    expect(scanQuotaIdx).toBeGreaterThan(scanSchemaIdx)

    const ragSchemaIdx = src.indexOf('GRAPHRAG_ARGS_SCHEMA.safeParse(args)')
    const ragQuotaIdx = src.indexOf('consumeDkpApiKeyQuotaAtomic(db, apiKeyCtx)', ragSchemaIdx)
    expect(ragSchemaIdx).toBeGreaterThan(-1)
    expect(ragQuotaIdx).toBeGreaterThan(ragSchemaIdx)

    expect(src).toContain('.strict()')
    expect(src).toContain('SENTINEL_MAX_CODE_BYTES')
    expect(src).not.toContain('Math.min(20, Math.max(1, args.topK))')
  })

  it('fails closed on RPM DB failure and uses shared atomic monthly quota + revocation handling', () => {
    expect(src).toContain('consumeMcpRpmFailClosed')
    expect(src).toContain("if (rpm.reason === 'DB_ERROR')")
    expect(src).toContain("if (quota.reason === 'KEY_REVOKED')")
    expect(src).toContain("if (quota.reason === 'DB_ERROR')")
    expect(src).toContain('statusCode: 429')
    expect(src).toContain('X-RateLimit-Limit-Monthly')
    expect(src).toContain('verifyDkpApiKey(db, bearerMatch[1].trim(), false)')
  })

  it('fixes GraphRAG verdict/engineVersion metadata and documents side effects accurately', () => {
    expect(src).not.toContain('rag as any)?.abstained')
    expect(src).toContain("rag.verdict === 'ABSTAIN'")
    expect(src).toContain('SENTINEL_GRAPHRAG_ENGINE_VERSION')
    expect(src).not.toContain('SENTINEL_ENGINE_SAST_VERSION')
    expect(src).toContain('dkp_graph_runs')
    expect(src).toContain('OpenRouter')
    expect(src).toContain('inputDigest:')
    expect(src).toContain('externalTransfer:')
    expect(src).toContain('telemetryRecorded: rag.runId !== null')
  })
})

describe('rateLimit & apiGateway quota unification', () => {
  it('bypasses premature increment in rateLimit.ts for /api/mcp', () => {
    const rl = readRepo('server/middleware/rateLimit.ts')
    expect(rl).toContain("pathname === '/api/mcp'")
  })

  it('reuses consumeDkpApiKeyQuotaAtomic in apiGateway.ts', () => {
    const gw = readRepo('server/middleware/apiGateway.ts')
    expect(gw).toContain('consumeDkpApiKeyQuotaAtomic')
    expect(gw).toContain("quota.reason === 'KEY_REVOKED'")
    expect(gw).toContain("quota.reason === 'DB_ERROR'")
  })

  it('fails closed on revocation race in verifyDkpApiKey.ts', () => {
    const vk = readRepo('server/utils/verifyDkpApiKey.ts')
    expect(vk).not.toContain('effectiveUsageCount + 1')
    expect(vk).not.toContain('Number(row.requestsCount || 0) + (incrementUsage ? 1 : 0)')
    expect(vk).toContain('if (returnedCount === undefined)')
    expect(vk).toContain('if (returnedGwCount === undefined)')
    expect(vk).toContain('export async function consumeDkpApiKeyQuotaAtomic')
  })
})

describe('cli/dkp-mcp.mjs proxy hardening', () => {
  it('allows default DevKernelPulse HTTPS hosts and rejects insecure or unauthorized overrides', () => {
    expect(validateMcpEndpointUrl('https://devkernelpulse.org/api/mcp').isCustomHost).toBe(false)
    expect(validateMcpEndpointUrl('https://api.devkernelpulse.org/api/mcp').isCustomHost).toBe(false)

    expect(() => validateMcpEndpointUrl('http://devkernelpulse.org/api/mcp')).toThrow(/HTTPS/i)
    expect(() => validateMcpEndpointUrl('https://evil.example/api/mcp')).toThrow(/Host non autorizzato/i)
    expect(() => validateMcpEndpointUrl('https://user:pass@devkernelpulse.org/api/mcp')).toThrow(/credenziali/i)
    expect(() => validateMcpEndpointUrl('http://localhost:3000/api/mcp')).toThrow(/HTTPS/i)

    expect(
      validateMcpEndpointUrl('http://localhost:3000/api/mcp', { allowLocalhost: true }).redacted
    ).toBe('http://localhost:3000/api/mcp')
    expect(
      validateMcpEndpointUrl('https://staging.example.com/api/mcp?secret=1', { allowCustomHost: true }).redacted
    ).toBe('https://staging.example.com/api/mcp')
    expect(redactEndpointUrl('https://devkernelpulse.org/api/mcp?token=abc#frag')).toBe(
      'https://devkernelpulse.org/api/mcp'
    )
  })

  it('adds Streamable HTTP 2026-07-28 headers for modern requests only', () => {
    const legacy = buildMcpRequestHeaders('dkp_live_abc', {
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { protocolVersion: '2025-11-25' }
    })
    expect(legacy['MCP-Protocol-Version']).toBeUndefined()
    expect(legacy['Mcp-Method']).toBeUndefined()

    const modern = buildMcpRequestHeaders('dkp_live_abc', {
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: {
        name: 'sentinel_scan_code',
        arguments: { code: 'const x = 1' },
        _meta: { 'io.modelcontextprotocol/protocolVersion': '2026-07-28' }
      }
    })
    expect(modern['MCP-Protocol-Version']).toBe('2026-07-28')
    expect(modern['Mcp-Method']).toBe('tools/call')
    expect(modern['Mcp-Name']).toBe('sentinel_scan_code')
  })

  it('blocks redirects, swallows 202 notifications cleanly, and redacts logged URLs', async () => {
    const out: string[] = []
    const err: string[] = []

    const redirectFetch = vi.fn(async (_url: string, init: any) => {
      expect(init.redirect).toBe('manual')
      return new Response(null, { status: 302, headers: { Location: 'https://evil.example/' } })
    })
    await forwardJsonRpcLine(
      JSON.stringify({ jsonrpc: '2.0', id: 7, method: 'tools/list' }),
      {
        endpoint: 'https://devkernelpulse.org/api/mcp?debug=secret',
        redactedEndpoint: 'https://devkernelpulse.org/api/mcp',
        apiKey: 'dkp_live_secret_test',
        fetchImpl: redirectFetch,
        writeOut: (s: string) => out.push(s),
        writeErr: (s: string) => err.push(s)
      }
    )
    expect(JSON.parse(out[0]).error.message).toMatch(/redirect/i)
    expect(err.join('')).not.toContain('debug=secret')
    expect(err.join('')).not.toContain('dkp_live_secret_test')

    const out2: string[] = []
    const err2: string[] = []
    const notifyFetch = vi.fn(async () => new Response(null, { status: 202 }))
    await forwardJsonRpcLine(
      JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }),
      {
        endpoint: 'https://devkernelpulse.org/api/mcp',
        redactedEndpoint: 'https://devkernelpulse.org/api/mcp',
        apiKey: 'dkp_live_secret_test',
        fetchImpl: notifyFetch,
        writeOut: (s: string) => out2.push(s),
        writeErr: (s: string) => err2.push(s)
      }
    )
    expect(out2).toHaveLength(0)
    expect(err2).toHaveLength(0)
  })
})
