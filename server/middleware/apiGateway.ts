// server/middleware/apiGateway.ts
import { getDb } from '~~/server/utils/db'
import { apiLogs } from '~~/server/db/schema'
import {
  DKP_TIER_QUOTAS,
  consumeDkpApiKeyQuotaAtomic,
  verifyDkpApiKey
} from '~~/server/utils/verifyDkpApiKey'
import { getTrustedClientIp } from '~~/server/utils/clientIp'
import { recordFunnelEventDirect } from '~~/server/utils/dkpFunnel'
import { isCanaryDecoyPath, detectCanaryToken, recordCanaryEvent, applyCanaryParityDelay, isAuthorizedCanaryTest } from '~~/server/utils/canaryAof'

const SYSTEM_SEED_NAMES = new Set([
  'DKP Internal Sentinel Worker',
  'BEMYAGENT TTEV Telemetry Bridge'
])

export default defineEventHandler(async (event) => {
  const url = getRequestURL(event)

  // Applichiamo la verifica del Gateway solo alle rotte API commerciali (/api/v1/)
  if (!url.pathname.startsWith('/api/v1/')) {
    return
  }

  if (isCanaryDecoyPath(url.pathname)) {
    return
  }

  const startTime = performance.now()
  const reqHeaders = getRequestHeaders(event)

  // Accetta solo header (rimosso ?apiKey= in query string per evitare leak nei log HTTP e Referer)
  let rawApiKey = (reqHeaders['x-api-key'] || reqHeaders['X-API-Key']) as string | undefined

  if (!rawApiKey && reqHeaders.authorization) {
    const parts = reqHeaders.authorization.trim().split(/\s+/)
    if (parts.length === 2 && (parts[0].toLowerCase() === 'bearer' || parts[0].toLowerCase() === 'apikey')) {
      rawApiKey = parts[1]
    }
  }

  if (rawApiKey) {
    const canaryHit = detectCanaryToken(rawApiKey)
    if (canaryHit.matched) {
      const isTest = isAuthorizedCanaryTest(event)
      const [, res] = await Promise.all([
        applyCanaryParityDelay(),
        recordCanaryEvent(event, {
          eventType: 'HONEY_TOKEN_REUSE',
          route: url.pathname,
          tokenMatched: canaryHit.tokenHint,
          payloadSummary: 'honey-token in API auth header',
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
      setResponseStatus(event, 401)
      return {
        success: false,
        code: 'INVALID_API_KEY',
        message: 'API Key non valida o revocata.'
      }
    }
  }

  if (!rawApiKey) {
    setResponseStatus(event, 401)
    return {
      success: false,
      code: 'MISSING_API_KEY',
      message: 'API Key mancante. Invia la chiave nell\'header "X-API-Key" o "Authorization: Bearer <key>".'
    }
  }

  const db = await getDb()
  if (!db) {
    setResponseStatus(event, 503)
    return {
      success: false,
      code: 'DB_UNAVAILABLE',
      message: 'Database temporaneamente non disponibile.'
    }
  }

  try {
    // Una sola verifica scrypt per richiesta (niente doppio scan DB)
    const keyRecord = await verifyDkpApiKey(db, rawApiKey, false)

    if (!keyRecord) {
      setResponseStatus(event, 401)
      return {
        success: false,
        code: 'INVALID_API_KEY',
        message: 'API Key non valida, revocata o inesistente nel sistema.'
      }
    }

    const roleTier = (keyRecord.role || 'FREE').toUpperCase()
    const maxQuota = DKP_TIER_QUOTAS[roleTier] || DKP_TIER_QUOTAS.FREE
    const isAdminTier = roleTier === 'ADMIN'

    const quota = await consumeDkpApiKeyQuotaAtomic(db, keyRecord)

    if (!quota.ok) {
      if (quota.reason === 'KEY_REVOKED') {
        setResponseStatus(event, 401)
        return {
          success: false,
          code: 'INVALID_API_KEY',
          message: 'API Key revocata o disattivata.'
        }
      }
      if (quota.reason === 'DB_ERROR') {
        setResponseStatus(event, 503)
        return {
          success: false,
          code: 'DB_UNAVAILABLE',
          message: 'Servizio verifica quota temporaneamente non disponibile.'
        }
      }

      const currentUsage = quota.currentUsage
      setResponseHeader(event, 'X-RateLimit-Limit', maxQuota)
      setResponseHeader(event, 'X-RateLimit-Remaining', 0)
      setResponseHeader(event, 'X-RateLimit-Tier', roleTier)
      setResponseStatus(event, 429)

      const latencyMs = Math.round(performance.now() - startTime)
      const clientIp = getTrustedClientIp(event)

      if (keyRecord.source === 'api_keys') {
        db.insert(apiLogs).values({
          apiKeyId: keyRecord.id,
          endpoint: url.pathname,
          method: event.method,
          statusCode: 429,
          ipAddress: clientIp,
          latencyMs,
          errorMessage: 'QUOTA_EXCEEDED'
        }).catch(err => console.error('Errore scrittura api_log:', err))
      }

      return {
        success: false,
        code: 'QUOTA_EXCEEDED',
        message: `Quota limite mensile superata per il piano ${roleTier} (${currentUsage}/${maxQuota} chiamate).`
      }
    }

    const nextUsage = quota.usageCount
    const remaining = quota.remaining

    setResponseHeader(event, 'X-RateLimit-Limit', isAdminTier ? 'Unlimited' : maxQuota)
    setResponseHeader(event, 'X-RateLimit-Remaining', isAdminTier ? 'Unlimited' : remaining)
    setResponseHeader(event, 'X-RateLimit-Tier', roleTier)

    // Traccia la prima chiamata reale della chiave (escludendo eventuali chiavi seed interne)
    const isSeedKey =
      SYSTEM_SEED_NAMES.has(keyRecord.name) ||
      quota.keyHash === 'sha256_internal_sentinel' ||
      quota.keyHash === 'sha256_ttev_bridge'
    if (!isSeedKey && keyRecord.wasNeverUsed && nextUsage === 1) {
      recordFunnelEventDirect({
        eventType: 'api_first_call',
        visitorKind: 'unknown',
        channel: 'api',
        path: url.pathname,
        userId: keyRecord.source === 'api_keys' ? (Number(keyRecord.userId || 0) || null) : null,
        refId: `${keyRecord.source}:${keyRecord.id}`
      })
    }

    event.context.apiKey = {
      id: keyRecord.id,
      name: keyRecord.name,
      userId: keyRecord.userId,
      role: roleTier,
      source: keyRecord.source,
      usageCount: nextUsage,
      maxQuota,
      rateLimitRpm: Number(keyRecord.rateLimitRpm || 120)
    }

    event.node.res.on('finish', () => {
      if (keyRecord.source !== 'api_keys') return
      const latencyMs = Math.round(performance.now() - startTime)
      const statusCode = event.node.res.statusCode
      const clientIp = getTrustedClientIp(event)

      db.insert(apiLogs).values({
        apiKeyId: keyRecord.id,
        endpoint: url.pathname,
        method: event.method,
        statusCode,
        ipAddress: clientIp,
        latencyMs,
        errorMessage: statusCode >= 400 ? `HTTP_STATUS_${statusCode}` : null
      }).catch(err => console.error('Errore salvataggio asincrono api_log:', err))
    })
  } catch (err: any) {
    console.error('Errore critico Gateway API:', err)
    setResponseStatus(event, 500)
    return {
      success: false,
      code: 'GATEWAY_ERROR',
      message: 'Errore interno del Gateway durante l\'elaborazione della richiesta.'
    }
  }
})
