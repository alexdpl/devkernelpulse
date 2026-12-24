import { getHeader, getCookie, parseCookies } from 'h3'
import { neon } from '@neondatabase/serverless'
import { extractDkpUserFromEvent } from '~~/server/utils/session'

export interface DkpAuthIdentity {
  id: number
  username: string
  email?: string
  role?: string
  source: string
}

function getSqlClient() {
  const dbUrl = process.env.DATABASE_URL || useRuntimeConfig()?.databaseUrl || ''
  if (!dbUrl) return null
  return neon(String(dbUrl))
}

export function computeDkpGamificationMeta(rawXp: number) {
  const safeXp = Math.max(0, Math.floor(Number(rawXp) || 0))
  const level = Math.floor(safeXp / 250) + 1
  const levelProgressPct = Math.min(100, Math.round(((safeXp % 250) / 250) * 100))
  const xpToNextLevel = 250 - (safeXp % 250)

  const tiers = [
    { name: 'COMMUNITY MEMBER', minXp: 0, maxXp: 500 },
    { name: 'VERIFIED BUILDER', minXp: 500, maxXp: 2000 },
    { name: 'CORE PIONEER', minXp: 2000, maxXp: 5000 },
    { name: 'PULSE ARCHITECT', minXp: 5000, maxXp: 10000 },
    { name: 'S-TIER ARCHITECT', minXp: 10000, maxXp: 25000 }
  ]

  let currentTier = tiers[0]
  let nextTier: { name: string; minXp: number; maxXp: number } | null = tiers[1]

  for (let i = 0; i < tiers.length; i++) {
    if (safeXp >= tiers[i].minXp) {
      currentTier = tiers[i]
      nextTier = tiers[i + 1] || null
    }
  }

  return {
    xp: safeXp,
    level,
    levelProgressPct,
    xpToNextLevel,
    rankTier: currentTier.name,
    nextTier
  }
}

export async function resolveAuthenticatedDkpUser(event: any): Promise<DkpAuthIdentity | null> {
  const ctxUser = event?.context?.user || event?.context?.auth?.user
  if (ctxUser?.id && Number(ctxUser.id) > 0) {
    return {
      id: Number(ctxUser.id),
      username: String(ctxUser.username || ''),
      email: ctxUser.email ? String(ctxUser.email) : undefined,
      role: ctxUser.role ? String(ctxUser.role) : undefined,
      source: 'event.context.user'
    }
  }

  const sql = getSqlClient()
  if (!sql) return null

  const cookies = parseCookies(event) || {}
  const tokenCookie = cookies.dkp_token || cookies.dkp_auth_token || getCookie(event, 'dkp_token')

  const authHeader = String(getHeader(event, 'authorization') || '').trim()
  const bearerToken = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : ''
  const customToken = String(getHeader(event, 'x-dkp-token') || '').trim()

  // A. Sessione firmata verificata (rimosso JSON non firmato da cookie dkp_session)
  const signedSession = extractDkpUserFromEvent(event)
  if (signedSession?.id && Number(signedSession.id) > 0) {
    const rows = await sql.query(
      'SELECT id, username, email, role FROM users WHERE id = $1 LIMIT 1',
      [Number(signedSession.id)]
    ).catch(() => [])
    if (rows[0]) {
      return {
        id: Number(rows[0].id),
        username: String(rows[0].username),
        email: rows[0].email ? String(rows[0].email) : undefined,
        role: rows[0].role ? String(rows[0].role) : undefined,
        source: 'signed_session'
      }
    }
  }

  // B. Token JWT / Session / API Key (Authorization Bearer, x-dkp-token, cookie dkp_token)
  const candidateTokens = [bearerToken, customToken, tokenCookie].filter(Boolean)
  for (const tok of candidateTokens) {
    // 1. Rimossa decodifica JWT non verificata crittograficamente (fail-closed)

    // 2. Verifica su tabella api_keys tramite SHA-256
    if (tok.startsWith('dkp_')) {
      const crypto = await import('node:crypto')
      const keyHash = crypto.createHash('sha256').update(tok).digest('hex')
      const keyRows = await sql.query(
        `SELECT u.id, u.username, u.email, u.role
         FROM api_keys k
         JOIN users u ON u.id = k.user_id
         WHERE k.key_hash = $1
           AND UPPER(COALESCE(k.status, 'ACTIVE')) = 'ACTIVE'
         LIMIT 1`,
        [keyHash]
      ).catch(() => [])
      if (keyRows[0]) {
        return {
          id: Number(keyRows[0].id),
          username: String(keyRows[0].username),
          email: keyRows[0].email ? String(keyRows[0].email) : undefined,
          role: keyRows[0].role ? String(keyRows[0].role) : undefined,
          source: 'api_key'
        }
      }
    }
  }

  // C. Header x-dkp-user / cookie dkp_user non firmati rimossi (fail-closed)

  return null
}

export async function awardXpToDkpUser(
  event: any,
  deltaXp: number,
  reason: string,
  explicitUserId?: number | null
) {
  const sql = getSqlClient()
  if (!sql) return { awarded: false, reason: 'missing_database_url' }

  let targetUserId = explicitUserId && Number(explicitUserId) > 0 ? Number(explicitUserId) : 0
  if (!targetUserId) {
    const authUser = await resolveAuthenticatedDkpUser(event)
    if (authUser?.id) targetUserId = authUser.id
  }

  if (!targetUserId) {
    return { awarded: false, reason: 'unauthenticated_user' }
  }

  const safeDelta = Math.round(Number(deltaXp) || 0)
  if (safeDelta === 0) {
    return { awarded: false, reason: 'zero_delta' }
  }

  const updatedRows = await sql.query(
    `UPDATE users
     SET xp = GREATEST(0, COALESCE(xp, 0) + $1)
     WHERE id = $2
     RETURNING id, username, COALESCE(xp, 0)::int AS xp`,
    [safeDelta, targetUserId]
  ).catch(() => [])

  const updated = updatedRows[0]
  if (!updated) {
    return { awarded: false, reason: 'user_not_found' }
  }

  const newXp = Number(updated.xp || 0)

  // Mantieni sincronizzata anche la tabella wallet (se presente per l'utente)
  await sql.query(
    `UPDATE wallet SET xp_balance = $1 WHERE user_id = $2`,
    [newXp, targetUserId]
  ).catch(() => null)

  // Registra la transazione nel ledger ufficiale xp_transactions
  await sql.query(
    `INSERT INTO xp_transactions (user_id, action, points, created_at)
     VALUES ($1, $2, $3, NOW())`,
    [targetUserId, String(reason || 'Attività piattaforma DKP').slice(0, 120), safeDelta]
  ).catch(() => null)

  const meta = computeDkpGamificationMeta(newXp)
  return {
    awarded: true,
    userId: targetUserId,
    username: String(updated.username),
    delta: safeDelta,
    ...meta
  }
}
