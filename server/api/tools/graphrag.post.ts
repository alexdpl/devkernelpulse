// server/api/tools/graphrag.post.ts
// Public read-only demo endpoint for /tools/sentinel-graphrag (locked to dkp_public, FREE, maxHops=1)
import { executeSentinelGraphRagQuery } from '~~/server/utils/dkpGraphRag'
import { detectCanaryToken, recordCanaryEvent, applyCanaryParityDelay, isAuthorizedCanaryTest } from '~~/server/utils/canaryAof'

const RATE_WINDOW_MS = 60_000
const RATE_MAX_REQ = 20
const ipHits = new Map<string, { count: number; resetAt: number }>()

function checkPublicRateLimit(ip: string): boolean {
  const now = Date.now()
  const entry = ipHits.get(ip)
  if (!entry || now > entry.resetAt) {
    if (ipHits.size > 1000) ipHits.clear()
    ipHits.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS })
    return true
  }
  if (entry.count >= RATE_MAX_REQ) return false
  entry.count++
  return true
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

  const fwd = getRequestHeader(event, 'cf-connecting-ip') || getRequestHeader(event, 'x-forwarded-for') || 'unknown'
  const ip = String(fwd).split(',')[0].trim() || 'unknown'
  if (!checkPublicRateLimit(ip)) {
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
        payloadSummary: `kind:${canaryHit.kind}`,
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