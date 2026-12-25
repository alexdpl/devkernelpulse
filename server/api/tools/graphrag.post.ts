// server/api/tools/graphrag.post.ts
// Public read-only demo endpoint for /tools/sentinel-graphrag (locked to dkp_public, FREE, maxHops=1)
import { createHash } from 'node:crypto'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { getTrustedClientIp } from '~~/server/utils/clientIp'
import { executeSentinelGraphRagQuery } from '~~/server/utils/dkpGraphRag'
import { detectCanaryToken, recordCanaryEvent, applyCanaryParityDelay, isAuthorizedCanaryTest } from '~~/server/utils/canaryAof'

const RATE_WINDOW_MS = 60_000
const RATE_MAX_REQ = 20
const MAX_FALLBACK_KEYS = 1000
const fallbackIpHits = new Map<string, { count: number; resetAt: number }>()
let rateTableReady = false

function checkFallbackRateLimit(bucketKey: string): boolean {
  const now = Date.now()
  if (fallbackIpHits.size >= MAX_FALLBACK_KEYS) {
    for (const [k, v] of fallbackIpHits.entries()) {
      if (now >= v.resetAt) fallbackIpHits.delete(k)
    }
    if (fallbackIpHits.size >= MAX_FALLBACK_KEYS) {
      const oldest = fallbackIpHits.keys().next().value
      if (oldest !== undefined) fallbackIpHits.delete(oldest)
    }
  }
  const entry = fallbackIpHits.get(bucketKey)
  if (!entry || now >= entry.resetAt) {
    fallbackIpHits.set(bucketKey, { count: 1, resetAt: now + RATE_WINDOW_MS })
    return true
  }
  if (entry.count >= RATE_MAX_REQ) return false
  entry.count++
  return true
}

async function checkPublicRateLimit(ip: string): Promise<boolean> {
  const bucketKey = 'graphrag:' + createHash('sha256').update(ip || 'unknown').digest('hex').slice(0, 24)
  try {
    const db = await getDb()
    if (!db) return checkFallbackRateLimit(bucketKey)

    if (!rateTableReady) {
      let ddlOk = true
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS dkp_public_demo_rate_limits (
          bucket_key VARCHAR(64) PRIMARY KEY,
          hit_count INT NOT NULL,
          reset_at TIMESTAMPTZ NOT NULL
        );
      `).catch(() => { ddlOk = false })
      if (ddlOk) rateTableReady = true
    }

    const nextResetIso = new Date(Date.now() + RATE_WINDOW_MS).toISOString()
    const res: any = await db.execute(sql`
      INSERT INTO dkp_public_demo_rate_limits (bucket_key, hit_count, reset_at)
      VALUES (${bucketKey}, 1, ${nextResetIso}::timestamptz)
      ON CONFLICT (bucket_key) DO UPDATE
        SET hit_count = CASE
              WHEN dkp_public_demo_rate_limits.reset_at <= NOW() THEN 1
              ELSE dkp_public_demo_rate_limits.hit_count + 1
            END,
            reset_at = CASE
              WHEN dkp_public_demo_rate_limits.reset_at <= NOW() THEN ${nextResetIso}::timestamptz
              ELSE dkp_public_demo_rate_limits.reset_at
            END
      RETURNING hit_count;
    `)

    if (Math.random() < 0.01) {
      db.execute(sql`DELETE FROM dkp_public_demo_rate_limits WHERE reset_at < NOW() - INTERVAL '1 hour';`).catch(() => null)
    }

    const rows = Array.isArray(res) ? res : (res?.rows || [])
    return Number(rows[0]?.hit_count || 1) <= RATE_MAX_REQ
  } catch {
    return checkFallbackRateLimit(bucketKey)
  }
}

function sanitizeInputQuery(raw: string): string {
  return String(raw || '')
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, '')
    .replace(/[\u{E0000}-\u{E007F}]/gu, '')
    .trim()
    .slice(0, 400)
}

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store')

  const ip = getTrustedClientIp(event)
  if (!(await checkPublicRateLimit(ip))) {
    setResponseStatus(event, 429)
    return { success: false, code: 'RATE_LIMITED', message: 'Limite demo pubblica raggiunto (20 req/min). Crea una chiave API gratuita su /settings.' }
  }

  const body = (await readBody(event).catch(() => null)) || {}
  const canaryHit = detectCanaryToken(body?.query)
  if (canaryHit.matched) {
    const isTest = isAuthorizedCanaryTest(event)
    const [, res] = await Promise.all([
      applyCanaryParityDelay(),
      recordCanaryEvent(event, {
        eventType: 'PROMPT_TRIPWIRE',
        route: '/api/tools/graphrag',
        tokenMatched: canaryHit.tokenHint,
        payloadSummary: 'kind:' + canaryHit.kind,
        severity: 'CRITICAL',
        riskScore: 100,
        forceFlush: isTest
      })
    ])
    if (isTest) {
      setResponseHeader(event, 'X-DKP-Canary-Mode', res.mode)
      setResponseHeader(event, 'X-DKP-Canary-Threat-Id', res.threatId)
      setResponseHeader(event, 'X-DKP-Canary-Vault-Block', String(res.vaultBlockNumber ?? ''))
      setResponseHeader(event, 'X-DKP-Canary-Db-Logged', String(res.dbLogged))
    }
    setResponseStatus(event, 400)
    return { success: false, code: 'INVALID_QUERY', message: 'Inserisci una domanda tecnica valida.' }
  }
  const query = sanitizeInputQuery(body?.query)
  if (query.length < 3) {
    setResponseStatus(event, 400)
    return { success: false, code: 'INVALID_QUERY', message: 'Inserisci una domanda tecnica di almeno 3 caratteri.' }
  }

  const mode = body?.mode === 'fast' ? 'fast' : 'audit'
  const topK = Math.max(1, Math.min(8, Number(body?.topK) || 5))

  try {
    const result = await executeSentinelGraphRagQuery({
      query,
      tenantId: 'dkp_public',
      tier: 'FREE',
      apiKeyId: null,
      mode,
      maxHops: 1,
      topK
    })
    return {
      success: true,
      scope: 'dkp_public (demo FREE, maxHops=1)',
      ...result
    }
  } catch (err: any) {
    console.error('[graphrag public demo error]', err?.message || err)
    setResponseStatus(event, 503)
    return { success: false, code: 'GRAPHRAG_UNAVAILABLE', message: 'Motore Sentinel GraphRAG temporaneamente non disponibile.' }
  }
})
