// server/api/user/gamification.get.ts
import { defineEventHandler, getCookie, setResponseHeader } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { extractDkpUserFromEvent } from '~~/server/utils/session'
import { ensureDkpGamificationSchema, ensureUserWallet } from '~~/server/utils/dkpGamification'

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store, no-cache, must-revalidate')
  const db = await getDb()
  if (!db) {
    return { success: true, data: { xp: 0, level: 'Kernel Initiate', badges: [] } }
  }

  try {
    await ensureDkpGamificationSchema(db).catch(() => null)
    const sessionUser = extractDkpUserFromEvent(event)
    const cookieUsername = getCookie(event, 'dkp_user') || ''

    let userRow: any = null
    if (sessionUser?.id && Number(sessionUser.id) > 0) {
      const res = await db.execute(sql`
        SELECT u.id, u.username, COALESCE(w.xp_balance, u.xp, 0) AS xp, COALESCE(w.pulse_balance, u.pulse_balance, 0) AS pulse_balance
        FROM users u
        LEFT JOIN wallet w ON w.user_id = u.id
        WHERE u.id = ${Number(sessionUser.id)}
        LIMIT 1;
      `)
      userRow = extractRows(res)[0] || null
    } else if (cookieUsername) {
      const res = await db.execute(sql`
        SELECT u.id, u.username, COALESCE(w.xp_balance, u.xp, 0) AS xp, COALESCE(w.pulse_balance, u.pulse_balance, 0) AS pulse_balance
        FROM users u
        LEFT JOIN wallet w ON w.user_id = u.id
        WHERE LOWER(u.username) = LOWER(${cookieUsername})
        LIMIT 1;
      `)
      userRow = extractRows(res)[0] || null
    }

    if (!userRow?.id) {
      return { success: true, data: { xp: 0, level: 'Kernel Initiate', badges: [] } }
    }

    const wallet = await ensureUserWallet(db, Number(userRow.id)).catch(() => null)
    const totalXp = Number(wallet?.xp_balance ?? userRow.xp ?? 0)

    const badgesRes = await db.execute(sql`
      SELECT b.name
      FROM user_badges ub
      JOIN badges b ON b.id = ub.badge_id
      WHERE ub.user_id = ${Number(userRow.id)}
      ORDER BY ub.awarded_at DESC;
    `).catch(() => [])
    const badges = extractRows(badgesRes).map((b: any) => String(b.name)).filter(Boolean)

    let level = 'COMMUNITY MEMBER'
    if (totalXp >= 10000) level = 'S-TIER ARCHITECT'
    else if (totalXp >= 5000) level = 'PULSE ARCHITECT'
    else if (totalXp >= 2000) level = 'CORE PIONEER'
    else if (totalXp >= 500) level = 'VERIFIED BUILDER'

    return {
      success: true,
      data: {
        xp: totalXp,
        pulseBalance: Number(wallet?.pulse_balance ?? userRow.pulse_balance ?? 0),
        level,
        badges: badges.length > 0 ? badges : ['Developer Member']
      }
    }
  } catch (err: any) {
    console.error('? Errore gamification:', err)
    return { success: true, data: { xp: 0, level: 'COMMUNITY MEMBER', badges: [] } }
  }
})
