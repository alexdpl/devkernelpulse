// server/utils/verifyDkpApiKey.ts
import crypto from 'node:crypto'
import { sql } from 'drizzle-orm'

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

export function verifyStoredKeyHash(plainKey: string, storedHash: string): boolean {
  const cleanKey = String(plainKey || '').trim()
  const cleanHash = String(storedHash || '').trim()
  if (!cleanKey || !cleanHash) return false

  // 1. Formato scrypt "salt:hex"
  if (cleanHash.includes(':')) {
    const parts = cleanHash.split(':')
    if (parts.length !== 2) return false
    const [salt, expectedHex] = parts
    if (!salt || !expectedHex || !/^[a-f0-9]+$/i.test(expectedHex)) return false
    try {
      const derivedBuf = crypto.scryptSync(cleanKey, salt, 64)
      const expectedBuf = Buffer.from(expectedHex, 'hex')
      if (derivedBuf.length !== expectedBuf.length) return false
      return crypto.timingSafeEqual(derivedBuf, expectedBuf)
    } catch {
      return false
    }
  }

  // 2. Formato SHA-256 hex (64 caratteri - Admin Gateway & chiavi master)
  if (/^[a-f0-9]{64}$/i.test(cleanHash)) {
    const computedHex = crypto.createHash('sha256').update(cleanKey).digest('hex')
    const a = Buffer.from(computedHex, 'hex')
    const b = Buffer.from(cleanHash, 'hex')
    if (a.length !== b.length) return false
    return crypto.timingSafeEqual(a, b)
  }

  return false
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
    if (incrementUsage) {
      await db.execute(sql`
        UPDATE api_keys
        SET usage_count = COALESCE(usage_count, 0) + 1,
            last_used_at = NOW()
        WHERE id = ${Number(matchedUserKey.id)};
      `).catch(() => null)
    }

    return {
      id: Number(matchedUserKey.id),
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

  const matchedGatewayKey = extractRows(gatewayKeysRes).find((row) =>
    verifyStoredKeyHash(cleanKey, String(row.keyHash || ''))
  )

  if (matchedGatewayKey) {
    if (incrementUsage) {
      await db.execute(sql`
        UPDATE dkp_api_keys
        SET requests_count = COALESCE(requests_count, 0) + 1
        WHERE id = ${Number(matchedGatewayKey.id)};
      `).catch(() => null)
    }

    return {
      id: Number(matchedGatewayKey.id),
      userId: 1,
      name: String(matchedGatewayKey.label || 'DKP Gateway Key'),
      role: String(matchedGatewayKey.tier || 'ENTERPRISE').toUpperCase(),
      usageCount: Number(matchedGatewayKey.requestsCount || 0),
      source: 'dkp_api_keys',
      rateLimitRpm: Number(matchedGatewayKey.rateLimitRpm || 120)
    }
  }

  return null
}