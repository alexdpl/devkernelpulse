// server/middleware/rateLimit.ts
import crypto from 'node:crypto'
import { defineEventHandler, createError, setResponseHeaders, getRequestHeader, getMethod } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { consumeDkpApiKeyQuotaAtomic, verifyDkpApiKey } from '~~/server/utils/verifyDkpApiKey'
import { recordFunnelEventDirect } from '~~/server/utils/dkpFunnel'
import { getTrustedClientIp } from '~~/server/utils/clientIp'
import { isServerSuperAdmin } from '~~/server/utils/rbac'

const AUTH_FAIL_LIMIT_PER_MIN = 20
let rateLimitSchemaReady = false

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

function safeTimingEqual(a: string, b: string): boolean {
  if (!a || !b) return false
  const bufA = Buffer.from(a, 'utf8')
  const bufB = Buffer.from(b, 'utf8')
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

async function ensureRateLimitSchema(db: any): Promise<boolean> {
  if (rateLimitSchemaReady) return true
  try {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS dkp_rate_limit_buckets (
        bucket_key VARCHAR(160) NOT NULL,
        window_start TIMESTAMPTZ NOT NULL,
        count INTEGER NOT NULL DEFAULT 1,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (bucket_key, window_start)
      );
    `)
    rateLimitSchemaReady = true
    return true
  } catch (err: any) {
    console.warn('[RATE LIMIT] Impossibile creare dkp_rate_limit_buckets:', err?.message || err)
    return false
  }
}

function currentWindowBounds(windowSeconds = 60) {
  const nowMs = Date.now()
  const windowMs = windowSeconds * 1000
  const windowStartMs = Math.floor(nowMs / windowMs) * windowMs
  return {
    windowStartIso: new Date(windowStartMs).toISOString(),
    resetEpochSec: Math.ceil((windowStartMs + windowMs) / 1000),
    retryAfterSec: Math.max(1, Math.ceil((windowStartMs + windowMs - nowMs) / 1000))
  }
}

async function peekRateLimitBucket(db: any, bucketKey: string, limit: number): Promise<boolean> {
  if (!rateLimitSchemaReady) return true
  const { windowStartIso } = currentWindowBounds(60)
  try {
    const res = await db.execute(sql`
      SELECT count::int AS count
      FROM dkp_rate_limit_buckets
      WHERE bucket_key = ${bucketKey} AND window_start = ${windowStartIso}::timestamptz
      LIMIT 1;
    `)
    const count = Number(extractRows(res)[0]?.count || 0)
    return count < limit
  } catch {
    return true
  }
}

async function consumeRateLimitBucket(
  db: any,
  bucketKey: string,
  limit: number,
  windowSeconds = 60
): Promise<{ allowed: boolean; remaining: number; resetEpochSec: number; retryAfterSec: number; count: number } | null> {
  const ready = await ensureRateLimitSchema(db)
  if (!ready) return null
  const { windowStartIso, resetEpochSec, retryAfterSec } = currentWindowBounds(windowSeconds)
  try {
    const res = await db.execute(sql`
      INSERT INTO dkp_rate_limit_buckets (bucket_key, window_start, count, updated_at)
      VALUES (${bucketKey}, ${windowStartIso}::timestamptz, 1, NOW())
      ON CONFLICT (bucket_key, window_start)
      DO UPDATE SET count = dkp_rate_limit_buckets.count + 1, updated_at = NOW()
      RETURNING count::int AS count;
    `)
    const count = Number(extractRows(res)[0]?.count || 1)
    if (Math.random() < 0.01) {
      db.execute(sql`
        DELETE FROM dkp_rate_limit_buckets
        WHERE window_start < NOW() - INTERVAL '2 hours';
      `).catch(() => null)
    }
    return {
      allowed: count <= limit,
      remaining: Math.max(0, limit - count),
      resetEpochSec,
      retryAfterSec,
      count
    }
  } catch (err: any) {
    console.warn('[RATE LIMIT] Bucket SQL fallito (fail-open):', err?.message || err)
    return null
  }
}

export default defineEventHandler(async (event) => {
  const path = event.path || event.node?.req?.url || ''
  const method = getMethod(event)

  // 1. Bypass immediato per asset, preflight CORS, auth, Playground AI e /api/mcp
  //    (/api/mcp gestisce internamente auth Bearer, RPM fail-closed e quota mensile atomica dopo validazione JSON-RPC)
  const pathname = path.split('?')[0]
  if (
    !pathname.startsWith('/api/') ||
    pathname.startsWith('/_nuxt') ||
    pathname.startsWith('/api/_') ||
    pathname.startsWith('/api/ai/') ||
    pathname.startsWith('/api/auth/') ||
    pathname === '/api/mcp' ||
    pathname.startsWith('/api/mcp/') ||
    method === 'OPTIONS'
  ) {
    return
  }

  try {
    const xApiKeyHeader = (getRequestHeader(event, 'x-api-key') || '').trim()
    const authHeader = (getRequestHeader(event, 'authorization') || '').trim()
    const apiKey = xApiKeyHeader
      ? xApiKeyHeader
      : authHeader.replace(/^(?:Bearer|ApiKey)\s+/i, '').trim()
    const clientIp = getTrustedClientIp(event)

    // 2. Bypass completo solo per sessione con ruolo admin / superadmin
    if (isServerSuperAdmin(event.context.user)) {
      setResponseHeaders(event, {
        'X-RateLimit-Limit': 'Unlimited',
        'X-RateLimit-Remaining': 'Unlimited',
        'X-RateLimit-Reset': '0',
        'X-RateLimit-Bypass': 'true-admin-session',
        'X-Cloud-Region': 'europe-west4',
        'X-DKP-Version': 'v2.8.0-PURE-SQL-NEXT'
      })
      return
    }

    // apiGateway ha già verificato chiave e quota mensile (/api/v1/*): applica comunque RPM fail-closed senza sovrascrivere gli header mensili
    if (event.context.apiKey) {
      const ctxKey = event.context.apiKey
      if (String(ctxKey.role || '').toUpperCase() === 'ADMIN') {
        return
      }
      const dbCtx = await getDb()
      if (!dbCtx) {
        throw createError({
          statusCode: 503,
          statusMessage: 'Servizio rate limit temporaneamente non disponibile.'
        })
      }
      const rpmLimit = Math.max(10, Number(ctxKey.rateLimitRpm || 120))
      const bucket = await consumeRateLimitBucket(
        dbCtx,
        `apikey:${ctxKey.source}:${ctxKey.id}`,
        rpmLimit,
        60
      )
      if (!bucket) {
        throw createError({
          statusCode: 503,
          statusMessage: 'Servizio rate limit temporaneamente non disponibile.'
        })
      }
      if (!bucket.allowed) {
        setResponseHeaders(event, {
          'X-RateLimit-RPM-Limit': String(rpmLimit),
          'X-RateLimit-RPM-Remaining': '0',
          'X-RateLimit-RPM-Reset': String(bucket.resetEpochSec),
          'Retry-After': String(bucket.retryAfterSec),
          'X-Cloud-Region': 'europe-west4',
          'X-DKP-Version': 'v2.8.0-PURE-SQL-NEXT'
        })
        throw createError({
          statusCode: 429,
          statusMessage: `Rate limit superato (${bucket.count}/${rpmLimit} req/min).`
        })
      }
      setResponseHeaders(event, {
        'X-RateLimit-RPM-Limit': String(rpmLimit),
        'X-RateLimit-RPM-Remaining': String(bucket.remaining),
        'X-RateLimit-RPM-Reset': String(bucket.resetEpochSec)
      })
      return
    }

    // Non scambiare un Bearer JWT già verificato da auth.ts per una API key / license key
    if (!xApiKeyHeader && authHeader && event.context.authSource === 'bearer') {
      return
    }

    if (!apiKey) {
      return
    }

    // 3. Validazione chiavi di sistema (CRON_SECRET / DKP_MASTER_KEY)
    const systemSecrets = [
      process.env.CRON_SECRET,
      process.env.NUXT_CRON_SECRET,
      process.env.DKP_MASTER_KEY
    ]
      .map((s) => String(s || '').trim())
      .filter(Boolean)

    if (systemSecrets.some((secret) => safeTimingEqual(apiKey, secret))) {
      event.context.isAdmin = true
      event.context.authRole = 'ADMIN'
      setResponseHeaders(event, {
        'X-RateLimit-Limit': 'Unlimited',
        'X-RateLimit-Remaining': 'Unlimited',
        'X-RateLimit-Bypass': 'true-system-secret',
        'X-Cloud-Region': 'europe-west4',
        'X-DKP-Version': 'v2.8.0-PURE-SQL-NEXT'
      })
      return
    }

    const db = await getDb()
    if (!db) {
      if (/^dkp_live_/i.test(apiKey)) {
        throw createError({
          statusCode: 503,
          statusMessage: 'Servizio verifica API Key temporaneamente non disponibile.'
        })
      }
      return
    }

    // 4. Validazione unificata Developer & Gateway API Key (dkp_live_ / DKP_live_)
    if (/^dkp_live_/i.test(apiKey)) {
      const failBucket = `authfail:${clientIp}`
      const canVerify = await peekRateLimitBucket(db, failBucket, AUTH_FAIL_LIMIT_PER_MIN)
      if (!canVerify) {
        const { retryAfterSec, resetEpochSec } = currentWindowBounds(60)
        setResponseHeaders(event, {
          'X-RateLimit-Limit': String(AUTH_FAIL_LIMIT_PER_MIN),
          'X-RateLimit-Remaining': '0',
          'X-RateLimit-Reset': String(resetEpochSec),
          'Retry-After': String(retryAfterSec),
          'X-Cloud-Region': 'europe-west4',
          'X-DKP-Version': 'v2.8.0-PURE-SQL-NEXT'
        })
        throw createError({
          statusCode: 429,
          statusMessage: 'Troppi tentativi API Key non validi. Riprova tra un minuto.'
        })
      }

      const matchedKey = await verifyDkpApiKey(db, apiKey, false)

      if (!matchedKey) {
        await consumeRateLimitBucket(db, failBucket, AUTH_FAIL_LIMIT_PER_MIN, 60)
        throw createError({
          statusCode: 401,
          statusMessage: 'API Key non valida o revocata.'
        })
      }

      const roleTier = String(matchedKey.role || 'FREE').toUpperCase()
      const isAdminKey = roleTier === 'ADMIN'

      if (isAdminKey) {
        const adminQuota = await consumeDkpApiKeyQuotaAtomic(db, matchedKey)
        if (!adminQuota.ok && adminQuota.reason === 'KEY_REVOKED') {
          throw createError({ statusCode: 401, statusMessage: 'API Key non valida o revocata.' })
        }
        if (!adminQuota.ok && adminQuota.reason === 'DB_ERROR') {
          throw createError({ statusCode: 503, statusMessage: 'Servizio verifica quota temporaneamente non disponibile.' })
        }
        event.context.apiKey = {
          id: matchedKey.id,
          userId: matchedKey.userId,
          role: roleTier,
          source: matchedKey.source,
          rateLimitRpm: Number(matchedKey.rateLimitRpm || 120)
        }
        event.context.isAdmin = true
        event.context.authRole = 'ADMIN'
        setResponseHeaders(event, {
          'X-RateLimit-Limit': 'Unlimited',
          'X-RateLimit-Remaining': 'Unlimited',
          'X-RateLimit-Limit-Monthly': 'Unlimited',
          'X-RateLimit-Remaining-Monthly': 'Unlimited',
          'X-RateLimit-Tier': roleTier,
          'X-DKP-Client-IP': clientIp,
          'X-Cloud-Region': 'europe-west4',
          'X-DKP-Version': 'v2.8.0-PURE-SQL-NEXT'
        })
        return
      }

      // RPM fail-closed PRIMA del consumo mensile (un 429 RPM non brucia quota mensile)
      const rpmLimit = Math.max(10, Number(matchedKey.rateLimitRpm || 120))
      const bucket = await consumeRateLimitBucket(
        db,
        `apikey:${matchedKey.source}:${matchedKey.id}`,
        rpmLimit,
        60
      )

      if (!bucket) {
        throw createError({
          statusCode: 503,
          statusMessage: 'Servizio rate limit temporaneamente non disponibile.'
        })
      }

      if (!bucket.allowed) {
        setResponseHeaders(event, {
          'X-RateLimit-Limit': String(rpmLimit),
          'X-RateLimit-Remaining': '0',
          'X-RateLimit-Reset': String(bucket.resetEpochSec),
          'Retry-After': String(bucket.retryAfterSec),
          'X-DKP-Client-IP': clientIp,
          'X-Cloud-Region': 'europe-west4',
          'X-DKP-Version': 'v2.8.0-PURE-SQL-NEXT'
        })
        throw createError({
          statusCode: 429,
          statusMessage: `Rate limit superato (${bucket.count}/${rpmLimit} req/min).`
        })
      }

      const quota = await consumeDkpApiKeyQuotaAtomic(db, matchedKey)
      if (!quota.ok) {
        if (quota.reason === 'KEY_REVOKED') {
          throw createError({ statusCode: 401, statusMessage: 'API Key non valida o revocata.' })
        }
        if (quota.reason === 'DB_ERROR') {
          throw createError({ statusCode: 503, statusMessage: 'Servizio verifica quota temporaneamente non disponibile.' })
        }
        setResponseHeaders(event, {
          'X-RateLimit-Limit': String(rpmLimit),
          'X-RateLimit-Remaining': String(bucket.remaining),
          'X-RateLimit-Reset': String(bucket.resetEpochSec),
          'X-RateLimit-Limit-Monthly': String(quota.maxQuota),
          'X-RateLimit-Remaining-Monthly': '0',
          'X-RateLimit-Tier': roleTier,
          'X-DKP-Client-IP': clientIp,
          'X-Cloud-Region': 'europe-west4',
          'X-DKP-Version': 'v2.8.0-PURE-SQL-NEXT'
        })
        throw createError({
          statusCode: 429,
          statusMessage: `Quota limite mensile superata per il piano ${roleTier} (${quota.currentUsage}/${quota.maxQuota} chiamate).`
        })
      }

      const isSeedHash =
        quota.keyHash === 'sha256_internal_sentinel' ||
        quota.keyHash === 'sha256_ttev_bridge'
      if (!isSeedHash && matchedKey.wasNeverUsed && quota.usageCount === 1) {
        recordFunnelEventDirect({
          eventType: 'api_first_call',
          visitorKind: 'unknown',
          channel: 'api',
          path: pathname,
          userId: matchedKey.source === 'api_keys' ? (Number(matchedKey.userId || 0) || null) : null,
          refId: `${matchedKey.source}:${matchedKey.id}`
        })
      }

      event.context.apiKey = {
        id: matchedKey.id,
        userId: matchedKey.userId,
        role: roleTier,
        source: matchedKey.source,
        usageCount: quota.usageCount,
        maxQuota: quota.maxQuota,
        rateLimitRpm: rpmLimit
      }

      setResponseHeaders(event, {
        'X-RateLimit-Limit': String(rpmLimit),
        'X-RateLimit-Remaining': String(bucket.remaining),
        'X-RateLimit-Reset': String(bucket.resetEpochSec),
        'X-RateLimit-Limit-Monthly': String(quota.maxQuota),
        'X-RateLimit-Remaining-Monthly': String(quota.remaining),
        'X-RateLimit-Tier': roleTier,
        'X-DKP-Client-IP': clientIp,
        'X-Cloud-Region': 'europe-west4',
        'X-DKP-Version': 'v2.8.0-PURE-SQL-NEXT'
      })
      return
    }

    // 5. Fallback su tabella legacy licenses (Pure SQL, incremento atomico anti-TOCTOU)
    const licRes = await db.execute(sql`
      SELECT id, status, COALESCE(downloads_count, 0)::int AS "downloadsCount", COALESCE(max_downloads, 1000)::int AS "maxDownloads"
      FROM licenses
      WHERE license_key = ${apiKey}
      LIMIT 1;
    `)
    const license = extractRows(licRes)[0]

    if (!license) {
      throw createError({
        statusCode: 401,
        statusMessage: 'API Key non valida o revocata.'
      })
    }

    if (license.status !== 'active') {
      throw createError({
        statusCode: 403,
        statusMessage: `Licenza non attiva (Stato: ${license.status}).`
      })
    }

    const limit = Number(license.maxDownloads || 1000)
    const updLicRes = await db.execute(sql`
      UPDATE licenses
      SET downloads_count = COALESCE(downloads_count, 0) + 1
      WHERE id = ${Number(license.id)}
        AND status = 'active'
        AND COALESCE(downloads_count, 0) < ${limit}
      RETURNING downloads_count::int AS "downloadsCount";
    `)
    const updatedLic = extractRows(updLicRes)[0]

    if (!updatedLic) {
      setResponseHeaders(event, {
        'X-RateLimit-Limit': String(limit),
        'X-RateLimit-Remaining': '0',
        'Retry-After': '3600',
        'X-Cloud-Region': 'europe-west4',
        'X-DKP-Version': 'v2.8.0-PURE-SQL-NEXT'
      })
      throw createError({
        statusCode: 429,
        statusMessage: `Rate limit superato! Quota mensile esaurita (${limit}/${limit} req).`
      })
    }

    const remaining = Math.max(0, limit - Number(updatedLic.downloadsCount || 0))
    setResponseHeaders(event, {
      'X-RateLimit-Limit': String(limit),
      'X-RateLimit-Remaining': String(remaining),
      'X-DKP-Client-IP': clientIp,
      'X-Cloud-Region': 'europe-west4',
      'X-DKP-Version': 'v2.8.0-PURE-SQL-NEXT'
    })
  } catch (error: any) {
    if (error?.statusCode) {
      throw error
    }
    console.error('❌ Errore critico in v2.8 Rate Limit API:', error?.message)
  }
})
