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

export interface VerifiedDkpKey {
  id: number
  userId: number
  name: string
  role: string
  usageCount: number
  source: 'api_keys' | 'dkp_api_keys'
  rateLimitRpm?: number
}

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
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

export function verifyStoredKeyHash(plainKey: string, storedHash: string): boolean {
  const cleanKey = String(plainKey || '').trim()
  const cleanHash = String(storedHash || '').trim()
  if (!cleanKey || !cleanHash) return false

  if (!cleanHash.includes(":")) return false

  // Supporto scrypt salt:hex (sia N=32768 che N=16384, keylen 32 o 64 byte)
  const parts = cleanHash.split(':')
  if (parts.length !== 2) return false
  const [salt, expectedHex] = parts
  if (!salt || !expectedHex || !/^[a-f0-9]+$/i.test(expectedHex)) return false

  const expectedBuf = Buffer.from(expectedHex, 'hex')
  const keyLen = expectedBuf.length
  if (keyLen !== 32 && keyLen !== SCRYPT_KEYLEN) return false

  for (const costN of [SCRYPT_COST_N, SCRYPT_LEGACY_N]) {
    try {
      const derivedBuf = crypto.scryptSync(cleanKey, salt, keyLen, {
        N: costN,
        r: SCRYPT_BLOCK_R,
        p: SCRYPT_PARALLEL_P,
        maxmem: SCRYPT_MAXMEM
      })
      if (derivedBuf.length === expectedBuf.length && crypto.timingSafeEqual(derivedBuf, expectedBuf)) {
        return true
      }
    } catch {}
  }

  return false
}

function prioritizeByPrefix(rows: any[], cleanKey: string): any[] {
  return [...rows].sort((a, b) => {
    const aMatch = a?.keyPrefix && cleanKey.startsWith(String(a.keyPrefix)) ? 0 : 1
    const bMatch = b?.keyPrefix && cleanKey.startsWith(String(b.keyPrefix)) ? 0 : 1
    return aMatch - bMatch
  })
}

export async function verifyDkpApiKey(db: any, rawApiKey: string, incrementUsage = true): Promise<VerifiedDkpKey | null> {
  const cleanKey = String(rawApiKey || '').trim()
  if (!db || !cleanKey || !/^dkp_live_/i.test(cleanKey)) {
    return null
  }

  // 1. Tabella User/Developer api_keys
  const userKeysRes = await db.execute(sql`
    SELECT id, user_id AS "userId", name, role, status, key_prefix AS "keyPrefix", key_hash AS "keyHash", COALESCE(usage_count, 0)::int AS "usageCount"
    FROM api_keys
    WHERE UPPER(COALESCE(status, 'ACTIVE')) = 'ACTIVE'
    ORDER BY id DESC
    LIMIT 500;
  `).catch(() => [])

  const matchedUserKey = prioritizeByPrefix(extractRows(userKeysRes), cleanKey).find((row) =>
    verifyStoredKeyHash(cleanKey, String(row.keyHash || ''))
  )

  if (matchedUserKey) {
    const keyId = Number(matchedUserKey.id)
    const oldHash = String(matchedUserKey.keyHash || '')
    if (!oldHash.includes(':')) {
      const upgraded = hashDkpApiKey(cleanKey)
      await db.execute(sql`UPDATE api_keys SET key_hash = ${upgraded} WHERE id = ${keyId};`).catch(() => null)
    }
    if (incrementUsage) {
      const updRes = await db.execute(sql`
        UPDATE api_keys
        SET usage_count = COALESCE(usage_count, 0) + 1,
            last_used_at = NOW()
        WHERE id = ${keyId}
        RETURNING usage_count;
      `).catch(() => null)
      const returnedCount = extractRows(updRes)[0]?.usage_count
      if (returnedCount !== undefined && Number(returnedCount) === 1) {
        recordFunnelEventDirect({
          eventType: 'api_first_call',
          visitorKind: 'unknown',
          channel: 'api',
          path: null,
          userId: Number(matchedUserKey.userId || 0) || null,
          refId: `api_keys:${keyId}`
        })
      }
    }

    return {
      id: keyId,
      userId: Number(matchedUserKey.userId || 1),
      name: String(matchedUserKey.name || 'DKP API Key'),
      role: String(matchedUserKey.role || 'FREE').toUpperCase(),
      usageCount: Number(matchedUserKey.usageCount || 0) + (incrementUsage ? 1 : 0),
      source: 'api_keys',
      rateLimitRpm: 120
    }
  }

  // 2. Tabella Admin Gateway dkp_api_keys
  const gatewayKeysRes = await db.execute(sql`
    SELECT id, label, tier, key_prefix AS "keyPrefix", rate_limit_rpm AS "rateLimitRpm", key_hash AS "keyHash", COALESCE(requests_count, 0)::int AS "requestsCount"
    FROM dkp_api_keys
    WHERE is_active = TRUE
    ORDER BY id DESC
    LIMIT 500;
  `).catch(() => [])

  for (const row of prioritizeByPrefix(extractRows(gatewayKeysRes), cleanKey)) {
    const storedHash = String(row.keyHash || '').trim()
    const keyId = Number(row.id)
    if (verifyStoredKeyHash(cleanKey, storedHash)) {
      if (!storedHash.includes(':')) {
        const upgraded = hashDkpApiKey(cleanKey)
        await db.execute(sql`UPDATE dkp_api_keys SET key_hash = ${upgraded} WHERE id = ${keyId};`).catch(() => null)
      }
      if (incrementUsage) {
        const updGwRes = await db.execute(sql`
          UPDATE dkp_api_keys
          SET requests_count = COALESCE(requests_count, 0) + 1
          WHERE id = ${keyId}
          RETURNING requests_count;
        `).catch(() => null)
        const returnedGwCount = extractRows(updGwRes)[0]?.requests_count
        const isSystemSeed = storedHash === 'sha256_internal_sentinel' || storedHash === 'sha256_ttev_bridge'
        if (!isSystemSeed && returnedGwCount !== undefined && Number(returnedGwCount) === 1) {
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
        userId: 1,
        name: String(row.label || 'DKP Gateway Key'),
        role: String(row.tier || 'FREE').toUpperCase(),
        usageCount: Number(row.requestsCount || 0) + (incrementUsage ? 1 : 0),
        source: 'dkp_api_keys',
        rateLimitRpm: Number(row.rateLimitRpm || 120)
      }
    }
  }

  return null
}