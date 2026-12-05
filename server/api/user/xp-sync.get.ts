import { neon } from '@neondatabase/serverless'

export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store, no-cache, must-revalidate')

  const dbUrl = process.env.DATABASE_URL || useRuntimeConfig()?.databaseUrl || ''
  if (!dbUrl) {
    return { success: false, reason: 'missing_database_url' }
  }

  const sql = neon(String(dbUrl))
  const query = getQuery(event)
  const targetUsername = String(query.username || '').trim()

  async function readAndReconcileXp(whereClause: string, param: any) {
    const rows = await sql.query(
      `SELECT u.id, u.username, COALESCE(u.xp, 0)::int AS user_xp, COALESCE(w.xp_balance, 0)::int AS wallet_xp
       FROM users u
       LEFT JOIN wallet w ON w.user_id = u.id
       WHERE ${whereClause}
       LIMIT 1`,
      [param]
    ).catch(async () => {
      return await sql.query(
        `SELECT id, username, COALESCE(xp, 0)::int AS user_xp, 0::int AS wallet_xp
         FROM users
         WHERE ${whereClause.replace(/u\./g, '')}
         LIMIT 1`,
        [param]
      ).catch(() => [])
    })

    const row = rows[0]
    if (!row) return null

    const authoritativeXp = Math.max(Number(row.user_xp || 0), Number(row.wallet_xp || 0))
    if (Number(row.user_xp || 0) !== authoritativeXp) {
      await sql.query('UPDATE users SET xp = $1 WHERE id = $2', [authoritativeXp, Number(row.id)]).catch(() => null)
    }
    if (Number(row.wallet_xp || 0) !== authoritativeXp) {
      await sql.query('UPDATE wallet SET xp_balance = $1 WHERE user_id = $2', [authoritativeXp, Number(row.id)]).catch(() => null)
    }

    return {
      id: Number(row.id),
      username: String(row.username),
      xp: authoritativeXp
    }
  }

  if (targetUsername) {
    const userRow = await readAndReconcileXp('LOWER(u.username) = LOWER($1)', targetUsername)
    if (!userRow) return { success: false, reason: 'user_not_found' }
    const meta = computeDkpGamificationMeta(userRow.xp)
    return {
      success: true,
      userId: userRow.id,
      username: userRow.username,
      ...meta
    }
  }

  const authUser = await resolveAuthenticatedDkpUser(event)
  if (!authUser) {
    return {
      success: false,
      authenticated: false,
      reason: 'unauthenticated_session',
      authProbe: {
        hasAuthHeader: Boolean(getHeader(event, 'authorization')),
        hasDkpToken: Boolean(getHeader(event, 'x-dkp-token')),
        hasDkpUser: Boolean(getHeader(event, 'x-dkp-user')),
        cookieKeys: Object.keys(parseCookies(event) || {})
      }
    }
  }

  const userRow = await readAndReconcileXp('u.id = $1', authUser.id)
  const currentXp = Number(userRow?.xp || 0)
  const meta = computeDkpGamificationMeta(currentXp)

  return {
    success: true,
    authenticated: true,
    userId: authUser.id,
    username: authUser.username,
    authSource: authUser.source,
    ...meta
  }
})
