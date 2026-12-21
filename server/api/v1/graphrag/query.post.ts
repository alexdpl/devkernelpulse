// server/api/v1/graphrag/query.post.ts
// Commercial API endpoint behind apiGateway.ts (1x scrypt, header-only, atomic quota)
import { executeSentinelGraphRagQuery, redactSecrets } from '~~/server/utils/dkpGraphRag'
import { generateVaultProof } from '~~/server/utils/vaultCrypto'
import { detectCanaryToken, recordCanaryEvent, applyCanaryParityDelay, isAuthorizedCanaryTest } from '~~/server/utils/canaryAof'

function sanitizeInputQuery(raw: string): string {
  return String(raw || '')
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, '')
    .replace(/[\u{E0000}-\u{E007F}]/gu, '')
    .trim()
    .slice(0, 500)
}

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store')

  const apiKeyInfo = event.context.apiKey
  if (!apiKeyInfo) {
    setResponseStatus(event, 401)
    return {
      success: false,
      code: 'UNAUTHORIZED',
      message: 'API Key non validata dal Gateway.'
    }
  }

  const body = (await readBody(event).catch(() => null)) || {}
  const canaryHit = detectCanaryToken(body?.query)
  if (canaryHit.matched) {
    const isTest = isAuthorizedCanaryTest(event)
    const [, res] = await Promise.all([
      applyCanaryParityDelay(),
      recordCanaryEvent(event, {
        eventType: 'PROMPT_TRIPWIRE',
        route: '/api/v1/graphrag/query',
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
    return { success: false, code: 'INVALID_QUERY', message: 'Campo "query" non valido.' }
  }
  const query = sanitizeInputQuery(body?.query)
  if (query.length < 3) {
    setResponseStatus(event, 400)
    return {
      success: false,
      code: 'INVALID_QUERY',
      message: 'Campo "query" obbligatorio (min 3 caratteri, max 500).'
    }
  }

  const roleTier = String(apiKeyInfo.role || 'FREE').toUpperCase()
  const mode = body?.mode === 'fast' || body?.mode === 'diff' ? body.mode : 'audit'
  const requestedHops = typeof body?.maxHops === 'number' ? body.maxHops : undefined
  const topK = Math.max(1, Math.min(20, Number(body?.topK) || 5))

  try {
    // Sicurezza MVP-1: tenant_id bloccato server-side a dkp_public finche non esiste binding workspace->api_key
    const result = await executeSentinelGraphRagQuery({
      query,
      tenantId: 'dkp_public',
      tier: roleTier,
      apiKeyId: Number(apiKeyInfo.id) || null,
      mode,
      maxHops: requestedHops,
      topK
    })

    const vaultProof =
      body?.notarize === true && result.verdict !== 'ABSTAIN'
        ? generateVaultProof(
            `Sentinel GraphRAG Run #${result.runId ?? 'live'}`,
            JSON.stringify({ query: redactSecrets(query), verdict: result.verdict, citations: result.citations.map((c) => c.sha256) }),
            Number(apiKeyInfo.id) || 0
          )
        : undefined

    return {
      success: true,
      engine: 'Sentinel GraphRAG / PulseGraph Engine v2.8.0',
      clientContext: {
        keyId: apiKeyInfo.id,
        roleTier,
        requestsUsed: apiKeyInfo.usageCount,
        requestsMax: apiKeyInfo.maxQuota
      },
      ...result,
      ...(vaultProof ? { vaultProof } : {})
    }
  } catch (err: any) {
    console.error('[api/v1/graphrag/query error]', err?.message || err)
    setResponseStatus(event, 503)
    return {
      success: false,
      code: 'GRAPHRAG_UNAVAILABLE',
      message: 'Motore Sentinel GraphRAG temporaneamente non disponibile.'
    }
  }
})