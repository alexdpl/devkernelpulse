// server/utils/verifyDkpApiKey.ts
import crypto from 'node:crypto'
import { sql } from 'drizzle-orm'

const SCRYPT_COST_N = 32768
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
  if (!cleanKey || !cleanHash || !cleanHash.includes(':')) return false

  const parts = cleanHash.split(':')
  if (parts.length !== 2) return false
  const [salt, expectedHex] = parts
  if (!salt || !expectedHex || !/^[a-f0-9]+$/i.test(expectedHex)) return false

  const expectedBuf = Buffer.from(expectedHex, 'hex')

  // 1. Verifica con parametri KDF rafforzati (N=32768, r=8, p=1)
  try {
    const strongBuf = crypto.scryptSync(cleanKey, salt, expectedBuf.length, {
      N: SCRYPT_COST_N,
      r: SCRYPT_BLOCK_R,
      p: SCRYPT_PARALLEL_P,
      maxmem: SCRYPT_MAXMEM
    })
    if (strongBuf.length === expectedBuf.length && crypto.timingSafeEqual(strongBuf, expectedBuf)) {
      return true
    }
  } catch {
    // Fallback al profilo scrypt standard precedente (N=16384)
  }

  // 2. Retrocompatibilità con chiavi scrypt standard (N=16384) generate prima della v2.6.5
  try {
    const legacyScryptBuf = crypto.scryptSync(cleanKey, salt, expectedBuf.length)
    if (legacyScryptBuf.length === expectedBuf.length && crypto.timingSafeEqual(legacyScryptBuf, expectedBuf)) {
      return true
    }
  } catch {
    return false
  }

  return false
}

async function verifyLegacyGatewayDigestAndUpgrade(
  db: any,
  keyId: number,
  plainKey: string,
  storedHex: string
): Promise<boolean> {
  if (!/^[a-f0-9]{64}$/i.test(storedHex)) return false
  const subtle = globalThis.crypto?.subtle
  if (!subtle) return false

  const encoded = new TextEncoder().encode(plainKey)
  const digestBuffer = await subtle.digest('SHA-256', encoded)
  const computedBuf = Buffer.from(digestBuffer)
  const expectedBuf = Buffer.from(storedHex, 'hex')

  if (computedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(computedBuf, expectedBuf)) {
    return false
  }

  // Migrazione automatica one-shot verso scrypt ad alto costo computazionale
  const upgradedHash = hashDkpApiKey(plainKey)
  await db.execute(sql`
    UPDATE dkp_api_keys
    SET key_hash = ${upgradedHash}
    WHERE id = ${Number(keyId)};
  `).catch(() => null)

  return true
}

export async function verifyDkpApiKey(db: any, rawApiKey: string, incrementUsage = true): Promise<VerifiedDkpKey | null> {
  const cleanKey = String(rawApiKey || '').trim()
  if (!db || !cleanKey || !/^dkp_live_/i.test(cleanKey)) {
    return null
  }

  // 1. Ricerca nella tabella User/Developer api_keys
  const userKeysRes = await db.execute(sql`
    SELECT id, user_id AS "userId", name, role, status, key_hash AS "keyHash", COALESCE(usage_count, 0)::int AS "usageCount"
    FROM api_keys
    WHERE UPPER(status) = 'ACTIVE'
    ORDER BY id DESC
    LIMIT 500;
  `).catch(() => [])

  const matchedUserKey = extractRows(userKeysRes).find((row) =>
    verifyStoredKeyHash(cleanKey, String(row.keyHash || ''))
  )

  if (matchedUserKey) {
    const keyId = Number(matchedUserKey.id)
    if (incrementUsage) {
      await db.execute(sql`
        UPDATE api_keys
        SET usage_count = COALESCE(usage_count, 0) + 1,
            last_used_at = NOW()
        WHERE id = ${keyId};
      `).catch(() => null)
    }

    return {
      id: keyId,
      userId: Number(matchedUserKey.userId || 1),
      name: String(matchedUserKey.name || 'DKP API Key'),
      role: String(matchedUserKey.role || 'PRO').toUpperCase(),
      usageCount: Number(matchedUserKey.usageCount || 0),
      source: 'api_keys'
    }
  }

  // 2. Ricerca nella tabella Admin Gateway dkp_api_keys
  const gatewayKeysRes = await db.execute(sql`
    SELECT id, label, tier, rate_limit_rpm AS "rateLimitRpm", key_hash AS "keyHash", COALESCE(requests_count, 0)::int AS "requestsCount"
    FROM dkp_api_keys
    WHERE is_active = TRUE
    ORDER BY id DESC
    LIMIT 500;
  `).catch(() => [])

  for (const row of extractRows(gatewayKeysRes)) {
    const storedHash = String(row.keyHash || '').trim()
    const keyId = Number(row.id)
    const isValid = storedHash.includes(':')
      ? verifyStoredKeyHash(cleanKey, storedHash)
      : await verifyLegacyGatewayDigestAndUpgrade(db, keyId, cleanKey, storedHash)

    if (isValid) {
      if (incrementUsage) {
        await db.execute(sql`
          UPDATE dkp_api_keys
          SET requests_count = COALESCE(requests_count, 0) + 1
          WHERE id = ${keyId};
        `).catch(() => null)
      }

      return {
        id: keyId,
        userId: 1,
        name: String(row.label || 'DKP Gateway Key'),
        role: String(row.tier || 'ENTERPRISE').toUpperCase(),
        usageCount: Number(row.requestsCount || 0),
        source: 'dkp_api_keys',
        rateLimitRpm: Number(row.rateLimitRpm || 120)
      }
    }
  }

  return null
}