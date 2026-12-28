// server/middleware/apiGateway.ts
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { apiLogs } from '~~/server/db/schema'
import { verifyDkpApiKey } from '~~/server/utils/verifyDkpApiKey'
import { getTrustedClientIp } from '~~/server/utils/clientIp'
import { recordFunnelEventDirect } from '~~/server/utils/dkpFunnel'
import { isCanaryDecoyPath, detectCanaryToken, recordCanaryEvent, applyCanaryParityDelay, isAuthorizedCanaryTest } from '~~/server/utils/canaryAof'

const TIER_QUOTAS: Record<string, number> = {
  FREE: 1000,
  STARTER: 10000,
  PRO: 50000,
  ENTERPRISE: 1000000,
  ADMIN: 10000000
}

const SYSTEM_SEED_NAMES = new Set([
  'DKP Internal Sentinel Worker',
  'BEMYAGENT TTEV Telemetry Bridge'
])

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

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
    const maxQuota = TIER_QUOTAS[roleTier] || TIER_QUOTAS.FREE
    const isAdminTier = roleTier === 'ADMIN'

    // Incremento atomico condizionale su quota (race-safe, zero seconda verifica scrypt)
    const updRes = keyRecord.source === 'api_keys'
      ? await db.execute(
          isAdminTier
            ? sql`
                UPDATE api_keys
                SET usage_count = CASE
                      WHEN last_used_at IS NOT NULL
                        AND date_trunc('month', last_used_at AT TIME ZONE 'UTC') < date_trunc('month', NOW() AT TIME ZONE 'UTC')
                      THEN 1
                      ELSE COALESCE(usage_count, 0) + 1
                    END,
                    last_used_at = NOW()
                WHERE id = ${keyRecord.id}
                RETURNING usage_count AS cnt;
              `
            : sql`
                UPDATE api_keys
                SET usage_count = CASE
                      WHEN last_used_at IS NOT NULL
                        AND date_trunc('month', last_used_at AT TIME ZONE 'UTC') < date_trunc('month', NOW() AT TIME ZONE 'UTC')
                      THEN 1
                      ELSE COALESCE(usage_count, 0) + 1
                    END,
                    last_used_at = NOW()
                WHERE id = ${keyRecord.id}
                  AND (
                    (last_used_at IS NOT NULL AND date_trunc('month', last_used_at AT TIME ZONE 'UTC') < date_trunc('month', NOW() AT TIME ZONE 'UTC'))
                    OR COALESCE(usage_count, 0) < ${maxQuota}
                  )
                RETURNING usage_count AS cnt;
              `
        )
      : await db.execute(
          isAdminTier
            ? sql`
                UPDATE dkp_api_keys
                SET requests_count = CASE
                      WHEN last_used_at IS NOT NULL
                        AND date_trunc('month', last_used_at AT TIME ZONE 'UTC') < date_trunc('month', NOW() AT TIME ZONE 'UTC')
                      THEN 1
                      ELSE COALESCE(requests_count, 0) + 1
                    END,
                    last_used_at = NOW()
                WHERE id = ${keyRecord.id}
                  AND is_active = TRUE
                RETURNING requests_count AS cnt, key_hash;
              `
            : sql`
                UPDATE dkp_api_keys
                SET requests_count = CASE
                      WHEN last_used_at IS NOT NULL
                        AND date_trunc('month', last_used_at AT TIME ZONE 'UTC') < date_trunc('month', NOW() AT TIME ZONE 'UTC')
                      THEN 1
                      ELSE COALESCE(requests_count, 0) + 1
                    END,
                    last_used_at = NOW()
                WHERE id = ${keyRecord.id}
                  AND is_active = TRUE
                  AND (
                    (last_used_at IS NOT NULL AND date_trunc('month', last_used_at AT TIME ZONE 'UTC') < date_trunc('month', NOW() AT TIME ZONE 'UTC'))
                    OR COALESCE(requests_count, 0) < ${maxQuota}
                  )
                RETURNING requests_count AS cnt, key_hash;
              `
        )

    const updatedRow = extractRows(updRes)[0]

    if (!updatedRow) {
      const currentUsage = keyRecord.usageCount || maxQuota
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

    const nextUsage = Number(updatedRow.cnt || 1)
    const remaining = Math.max(0, maxQuota - nextUsage)

    setResponseHeader(event, 'X-RateLimit-Limit', isAdminTier ? 'Unlimited' : maxQuota)
    setResponseHeader(event, 'X-RateLimit-Remaining', isAdminTier ? 'Unlimited' : remaining)
    setResponseHeader(event, 'X-RateLimit-Tier', roleTier)

    // Traccia la prima chiamata reale della chiave (escludendo eventuali chiavi seed interne)
    const isSeedKey =
      SYSTEM_SEED_NAMES.has(keyRecord.name) ||
      updatedRow.key_hash === 'sha256_internal_sentinel' ||
      updatedRow.key_hash === 'sha256_ttev_bridge'
    if (!isSeedKey && nextUsage === 1) {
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
      maxQuota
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
