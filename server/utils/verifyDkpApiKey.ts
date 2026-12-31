// server/utils/verifyDkpApiKey.ts
import crypto from 'node:crypto'
import { sql } from 'drizzle-orm'
import { recordFunnelEventDirect } from '~~/server/utils/dkpFunnel'

const SCRYPT_COST_N = 32768
const SCRYPT_LEGACY_N = 16384
const SCRYPT_BLOCK_R = 8
const SCRYPT_PARALLEL_P = 1
const SCRYPT_KEYLEN = 64
const SCRYPT_MAXMEM = 64 * 1024 * 1024
const KEY_PREFIX_LENGTH = 16
const LEGACY_API_KEYS_LIMIT = 100
const LEGACY_GATEWAY_KEYS_LIMIT = 50
const INVALID_CACHE_MAX = 2048
const INVALID_CACHE_TTL_MS = 30_000

const invalidKeyCache = new Map<string, number>()

export const DKP_TIER_QUOTAS: Record<string, number> = {
  FREE: 1000,
  STARTER: 10000,
  PRO: 50000,
  ENTERPRISE: 1000000,
  ADMIN: 10000000
}

export type ConsumeDkpQuotaResult =
  | {
      ok: true
      usageCount: number
      maxQuota: number
      remaining: number
      isAdminTier: boolean
      keyHash?: string
    }
  | {
      ok: false
      reason: 'QUOTA_EXCEEDED' | 'KEY_REVOKED' | 'DB_ERROR'
      maxQuota: number
      currentUsage: number
    }

export interface VerifiedDkpKey {
  id: number
  userId: number
  name: string
  role: string
  usageCount: number
  source: 'api_keys' | 'dkp_api_keys'
  rateLimitRpm?: number
  wasNeverUsed?: boolean
}

export async function consumeDkpApiKeyQuotaAtomic(
  db: any,
  keyRecord: Pick<VerifiedDkpKey, 'id' | 'source' | 'role' | 'usageCount'>
): Promise<ConsumeDkpQuotaResult> {
  const roleTier = String(keyRecord.role || 'FREE').toUpperCase()
  const maxQuota = DKP_TIER_QUOTAS[roleTier] || DKP_TIER_QUOTAS.FREE
  const isAdminTier = roleTier === 'ADMIN'

  if (!db) {
    return { ok: false, reason: 'DB_ERROR', maxQuota, currentUsage: Number(keyRecord.usageCount || 0) }
  }

  try {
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
                  AND UPPER(COALESCE(status, 'ACTIVE')) = 'ACTIVE'
                RETURNING usage_count::int AS cnt;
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
                  AND UPPER(COALESCE(status, 'ACTIVE')) = 'ACTIVE'
                  AND (
                    (last_used_at IS NOT NULL AND date_trunc('month', last_used_at AT TIME ZONE 'UTC') < date_trunc('month', NOW() AT TIME ZONE 'UTC'))
                    OR COALESCE(usage_count, 0) < ${maxQuota}
                  )
                RETURNING usage_count::int AS cnt;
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
                RETURNING requests_count::int AS cnt, key_hash;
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
                RETURNING requests_count::int AS cnt, key_hash;
              `
        )

    const updatedRow = extractRows(updRes)[0]
    if (updatedRow) {
      const nextUsage = Number(updatedRow.cnt || 1)
      return {
        ok: true,
        usageCount: nextUsage,
        maxQuota,
        remaining: Math.max(0, maxQuota - nextUsage),
        isAdminTier,
        ...(updatedRow.key_hash ? { keyHash: String(updatedRow.key_hash) } : {})
      }
    }

    // Disambigua tra chiave revocata fra lookup e UPDATE vs quota mensile esaurita
    const stateRes = keyRecord.source === 'api_keys'
      ? await db.execute(sql`
          SELECT UPPER(COALESCE(status, 'ACTIVE')) AS status, COALESCE(usage_count, 0)::int AS cnt
          FROM api_keys
          WHERE id = ${keyRecord.id}
          LIMIT 1;
        `)
      : await db.execute(sql`
          SELECT is_active AS active, COALESCE(requests_count, 0)::int AS cnt
          FROM dkp_api_keys
          WHERE id = ${keyRecord.id}
          LIMIT 1;
        `)
    const stateRow = extractRows(stateRes)[0]
    const isStillActive = keyRecord.source === 'api_keys'
      ? stateRow?.status === 'ACTIVE'
      : Boolean(stateRow?.active)

    if (!stateRow || !isStillActive) {
      return { ok: false, reason: 'KEY_REVOKED', maxQuota, currentUsage: Number(stateRow?.cnt || 0) }
    }
    return {
      ok: false,
      reason: 'QUOTA_EXCEEDED',
      maxQuota,
      currentUsage: Number(stateRow?.cnt ?? keyRecord.usageCount ?? maxQuota)
    }
  } catch {
    return { ok: false, reason: 'DB_ERROR', maxQuota, currentUsage: Number(keyRecord.usageCount || 0) }
  }
}

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

function cacheDigest(cleanKey: string): string {
  return crypto.createHash('sha256').update(cleanKey, 'utf8').digest('hex')
}

function isInvalidCached(digest: string): boolean {
  const exp = invalidKeyCache.get(digest)
  if (!exp) return false
  if (exp < Date.now()) {
    invalidKeyCache.delete(digest)
    return false
  }
  return true
}

function markInvalidCached(digest: string): void {
  if (invalidKeyCache.size >= INVALID_CACHE_MAX) {
    const now = Date.now()
    for (const [k, exp] of invalidKeyCache.entries()) {
      if (exp < now) invalidKeyCache.delete(k)
    }
    if (invalidKeyCache.size >= INVALID_CACHE_MAX) {
      const firstKey = invalidKeyCache.keys().next().value
      if (firstKey) invalidKeyCache.delete(firstKey)
    }
  }
  invalidKeyCache.set(digest, Date.now() + INVALID_CACHE_TTL_MS)
}

export function hashDkpApiKey(plainKey: string): string {
  const cleanKey = String(plainKey || '').trim()
  if (!cleanKey) {
    throw new Error('[DKP Security] Impossibile eseguire hashing di una API Key vuota.')
  }
  const salt = crypto.randomBytes(16).toString('hex')
  const derivedHex = crypto
    .scryptSync(cleanKey, salt, SCRYPT_KEYLEN, {
      N: SCRYPT_COST_N,
      r: SCRYPT_BLOCK_R,
      p: SCRYPT_PARALLEL_P,
      maxmem: SCRYPT_MAXMEM
    })
    .toString('hex')
  return `${salt}:${derivedHex}`
}

export function verifyStoredKeyHashDetailed(
  plainKey: string,
  storedHash: string
): { valid: boolean; needsRehash: boolean } {
  const cleanKey = String(plainKey || '').trim()
  const cleanHash = String(storedHash || '').trim()
  if (!cleanKey || !cleanHash || !cleanHash.includes(':')) {
    return { valid: false, needsRehash: false }
  }

  const parts = cleanHash.split(':')
  if (parts.length !== 2) return { valid: false, needsRehash: false }
  const [salt, expectedHex] = parts
  if (!salt || !expectedHex || !/^[a-f0-9]+$/i.test(expectedHex)) {
    return { valid: false, needsRehash: false }
  }

  const expectedBuf = Buffer.from(expectedHex, 'hex')
  const keyLen = expectedBuf.length
  if (keyLen !== 32 && keyLen !== SCRYPT_KEYLEN) {
    return { valid: false, needsRehash: false }
  }

  for (const costN of [SCRYPT_COST_N, SCRYPT_LEGACY_N]) {
    try {
      const derivedBuf = crypto.scryptSync(cleanKey, salt, keyLen, {
        N: costN,
        r: SCRYPT_BLOCK_R,
        p: SCRYPT_PARALLEL_P,
        maxmem: SCRYPT_MAXMEM
      })
      if (derivedBuf.length === expectedBuf.length && crypto.timingSafeEqual(derivedBuf, expectedBuf)) {
        return {
          valid: true,
          needsRehash: costN !== SCRYPT_COST_N || keyLen !== SCRYPT_KEYLEN
        }
      }
    } catch {}
  }

  return { valid: false, needsRehash: false }
}

export function verifyStoredKeyHash(plainKey: string, storedHash: string): boolean {
  return verifyStoredKeyHashDetailed(plainKey, storedHash).valid
}

export async function verifyDkpApiKey(
  db: any,
  rawApiKey: string,
  incrementUsage = true
): Promise<VerifiedDkpKey | null> {
  const cleanKey = String(rawApiKey || '').trim()
  if (
    !db ||
    !cleanKey ||
    cleanKey.length < 16 ||
    cleanKey.length > 160 ||
    !/^dkp_live_[A-Za-z0-9_-]+$/i.test(cleanKey)
  ) {
    return null
  }

  const digest = cacheDigest(cleanKey)
  if (isInvalidCached(digest)) {
    return null
  }

  const prefix16 = cleanKey.slice(0, KEY_PREFIX_LENGTH)
  const prefix16Dots = `${prefix16}...`
  const prefix14 = cleanKey.slice(0, 14)
  let hadDbError = false

  const tryUserRows = async (rows: any[]): Promise<VerifiedDkpKey | null> => {
    for (const row of rows) {
      const check = verifyStoredKeyHashDetailed(cleanKey, String(row.keyHash || ''))
      if (!check.valid) continue

      invalidKeyCache.delete(digest)
      const keyId = Number(row.id)
      const currentPrefix = String(row.keyPrefix || '')
      const shouldUpgradePrefix = currentPrefix.length <= 9

      if (check.needsRehash && shouldUpgradePrefix) {
        const upgradedHash = hashDkpApiKey(cleanKey)
        await db.execute(sql`
          UPDATE api_keys
          SET key_hash = ${upgradedHash}, key_prefix = ${prefix16}
          WHERE id = ${keyId};
        `).catch(() => null)
      } else if (check.needsRehash) {
        const upgradedHash = hashDkpApiKey(cleanKey)
        await db.execute(sql`
          UPDATE api_keys SET key_hash = ${upgradedHash} WHERE id = ${keyId};
        `).catch(() => null)
      } else if (shouldUpgradePrefix) {
        await db.execute(sql`
          UPDATE api_keys SET key_prefix = ${prefix16} WHERE id = ${keyId};
        `).catch(() => null)
      }

      const rawUserId = Number(row.userId || 0)
      const safeUserId = Number.isSafeInteger(rawUserId) && rawUserId > 0 ? rawUserId : 0
      const wasNeverUsed = !row.lastUsedAt
      const isNewUtcMonth = Boolean(row.isNewUtcMonth)
      let effectiveUsageCount = isNewUtcMonth ? 0 : Number(row.usageCount || 0)

      if (incrementUsage) {
        const updRes = await db.execute(sql`
          UPDATE api_keys
          SET usage_count = CASE
                WHEN last_used_at IS NOT NULL
                  AND date_trunc('month', last_used_at AT TIME ZONE 'UTC') < date_trunc('month', NOW() AT TIME ZONE 'UTC')
                THEN 1
                ELSE COALESCE(usage_count, 0) + 1
              END,
              last_used_at = NOW()
          WHERE id = ${keyId}
            AND UPPER(COALESCE(status, 'ACTIVE')) = 'ACTIVE'
          RETURNING usage_count;
        `).catch(() => null)
        const returnedCount = extractRows(updRes)[0]?.usage_count
        if (returnedCount === undefined) {
          // Revoca concorrente tra SELECT e UPDATE (o errore DB): fail-closed
          return null
        }
        effectiveUsageCount = Number(returnedCount)
        if (wasNeverUsed && Number(returnedCount) === 1) {
          recordFunnelEventDirect({
            eventType: 'api_first_call',
            visitorKind: 'unknown',
            channel: 'api',
            path: null,
            userId: safeUserId > 0 ? safeUserId : null,
            refId: `api_keys:${keyId}`
          })
        }
      }

      return {
        id: keyId,
        userId: safeUserId,
        name: String(row.name || 'DKP API Key'),
        role: String(row.role || 'FREE').toUpperCase(),
        usageCount: effectiveUsageCount,
        source: 'api_keys',
        rateLimitRpm: 120,
        wasNeverUsed
      }
    }
    return null
  }

  const tryGatewayRows = async (rows: any[]): Promise<VerifiedDkpKey | null> => {
    for (const row of rows) {
      const storedHash = String(row.keyHash || '').trim()
      const check = verifyStoredKeyHashDetailed(cleanKey, storedHash)
      if (!check.valid) continue

      invalidKeyCache.delete(digest)
      const keyId = Number(row.id)
      if (check.needsRehash) {
        const upgradedHash = hashDkpApiKey(cleanKey)
        await db.execute(sql`
          UPDATE dkp_api_keys SET key_hash = ${upgradedHash} WHERE id = ${keyId};
        `).catch(() => null)
      }

      const wasNeverUsed = !row.lastUsedAt
      let effectiveGwUsage = Boolean(row.isNewUtcMonth) ? 0 : Number(row.requestsCount || 0)
      if (incrementUsage) {
        const updGwRes = await db.execute(sql`
          UPDATE dkp_api_keys
          SET requests_count = CASE
                WHEN last_used_at IS NOT NULL
                  AND date_trunc('month', last_used_at AT TIME ZONE 'UTC') < date_trunc('month', NOW() AT TIME ZONE 'UTC')
                THEN 1
                ELSE COALESCE(requests_count, 0) + 1
              END,
              last_used_at = NOW()
          WHERE id = ${keyId}
            AND is_active = TRUE
          RETURNING requests_count;
        `).catch(() => null)
        const returnedGwCount = extractRows(updGwRes)[0]?.requests_count
        if (returnedGwCount === undefined) {
          // Revoca concorrente tra SELECT e UPDATE (o errore DB): fail-closed
          return null
        }
        effectiveGwUsage = Number(returnedGwCount)
        if (wasNeverUsed && Number(returnedGwCount) === 1) {
          recordFunnelEventDirect({
            eventType: 'api_first_call',
            visitorKind: 'unknown',
            channel: 'api',
            path: null,
            userId: null,
            refId: `dkp_api_keys:${keyId}`
          })
        }
      }

      return {
        id: keyId,
        userId: 0,
        name: String(row.label || 'DKP Gateway Key'),
        role: String(row.tier || 'FREE').toUpperCase(),
        usageCount: effectiveGwUsage,
        source: 'dkp_api_keys',
        rateLimitRpm: Number(row.rateLimitRpm || 120),
        wasNeverUsed
      }
    }
    return null
  }

  // 1a. Lookup O(1) per prefisso selettivo su api_keys
  const userPrefixedRes = await db.execute(sql`
    SELECT id, user_id AS "userId", name, role, status, key_prefix AS "keyPrefix", key_hash AS "keyHash", COALESCE(usage_count, 0)::int AS "usageCount", last_used_at AS "lastUsedAt", (last_used_at IS NOT NULL AND date_trunc('month', last_used_at AT TIME ZONE 'UTC') < date_trunc('month', NOW() AT TIME ZONE 'UTC')) AS "isNewUtcMonth"
    FROM api_keys
    WHERE UPPER(COALESCE(status, 'ACTIVE')) = 'ACTIVE'
      AND key_prefix IN (${prefix16}, ${prefix14}, ${prefix16Dots})
    ORDER BY id DESC
    LIMIT 20;
  `).catch(() => { hadDbError = true; return [] })

  const matchedPrefixedUser = await tryUserRows(extractRows(userPrefixedRes))
  if (matchedPrefixedUser) return matchedPrefixedUser

  // 2a. Lookup O(1) per prefisso selettivo su dkp_api_keys
  const gwPrefixedRes = await db.execute(sql`
    SELECT id, label, tier, key_prefix AS "keyPrefix", rate_limit_rpm AS "rateLimitRpm", key_hash AS "keyHash", COALESCE(requests_count, 0)::int AS "requestsCount", last_used_at AS "lastUsedAt", (last_used_at IS NOT NULL AND date_trunc('month', last_used_at AT TIME ZONE 'UTC') < date_trunc('month', NOW() AT TIME ZONE 'UTC')) AS "isNewUtcMonth"
    FROM dkp_api_keys
    WHERE is_active = TRUE
      AND key_prefix IN (${prefix16Dots}, ${prefix16})
    ORDER BY id DESC
    LIMIT 20;
  `).catch(() => { hadDbError = true; return [] })

  const matchedPrefixedGw = await tryGatewayRows(extractRows(gwPrefixedRes))
  if (matchedPrefixedGw) return matchedPrefixedGw

  // 1b. Fallback bounded solo su chiavi legacy con prefisso generico (<= 9 char, auto-upgraded al primo match)
  const userLegacyRes = await db.execute(sql`
    SELECT id, user_id AS "userId", name, role, status, key_prefix AS "keyPrefix", key_hash AS "keyHash", COALESCE(usage_count, 0)::int AS "usageCount", last_used_at AS "lastUsedAt", (last_used_at IS NOT NULL AND date_trunc('month', last_used_at AT TIME ZONE 'UTC') < date_trunc('month', NOW() AT TIME ZONE 'UTC')) AS "isNewUtcMonth"
    FROM api_keys
    WHERE UPPER(COALESCE(status, 'ACTIVE')) = 'ACTIVE'
      AND LENGTH(COALESCE(key_prefix, '')) <= 9
    ORDER BY id DESC
    LIMIT ${LEGACY_API_KEYS_LIMIT};
  `).catch(() => { hadDbError = true; return [] })

  const matchedLegacyUser = await tryUserRows(extractRows(userLegacyRes))
  if (matchedLegacyUser) return matchedLegacyUser

  // 2b. Fallback bounded solo su chiavi gateway legacy con prefisso corto
  const gwLegacyRes = await db.execute(sql`
    SELECT id, label, tier, key_prefix AS "keyPrefix", rate_limit_rpm AS "rateLimitRpm", key_hash AS "keyHash", COALESCE(requests_count, 0)::int AS "requestsCount", last_used_at AS "lastUsedAt", (last_used_at IS NOT NULL AND date_trunc('month', last_used_at AT TIME ZONE 'UTC') < date_trunc('month', NOW() AT TIME ZONE 'UTC')) AS "isNewUtcMonth"
    FROM dkp_api_keys
    WHERE is_active = TRUE
      AND LENGTH(COALESCE(key_prefix, '')) <= 9
    ORDER BY id DESC
    LIMIT ${LEGACY_GATEWAY_KEYS_LIMIT};
  `).catch(() => { hadDbError = true; return [] })

  const matchedLegacyGw = await tryGatewayRows(extractRows(gwLegacyRes))
  if (matchedLegacyGw) return matchedLegacyGw

  if (!hadDbError) {
    markInvalidCached(digest)
  }
  return null
}
