// server/api/user/gamification.get.ts
import { defineEventHandler, getCookie, setResponseHeader } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { extractDkpUserFromEvent } from '~~/server/utils/session'
import { ensureDkpGamificationSchema, ensureUserWallet } from '~~/server/utils/dkpGamification'

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

function computeUnifiedLevel(xp: number) {
  const safeXp = Math.max(0, Math.floor(Number(xp) || 0))
  if (safeXp >= 10000) return { level: 5, rankTitle: 'S-TIER SOVEREIGN', nextLevelXp: 10000 }
  if (safeXp >= 5000) return { level: 4, rankTitle: 'PULSE ARCHITECT', nextLevelXp: 10000 }
  if (safeXp >= 2000) return { level: 3, rankTitle: 'CORE PIONEER', nextLevelXp: 5000 }
  if (safeXp >= 500) return { level: 2, rankTitle: 'VERIFIED BUILDER', nextLevelXp: 2000 }
  return { level: 1, rankTitle: 'KERNEL INITIATE', nextLevelXp: 500 }
}

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store, no-cache, must-revalidate')
  const db = await getDb()
  if (!db) {
    return { success: true, data: { xp: 0, level: 1, rankTitle: 'KERNEL INITIATE', nextLevelXp: 500, badges: [] } }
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
      return { success: true, data: { xp: 0, level: 1, rankTitle: 'KERNEL INITIATE', nextLevelXp: 500, badges: [] } }
    }

    const wallet = await ensureUserWallet(db, Number(userRow.id)).catch(() => null)
    const totalXp = Math.max(Number(wallet?.xp_balance ?? 0), Number(userRow.xp ?? 0))
    const meta = computeUnifiedLevel(totalXp)

    const badgesRes = await db.execute(sql`
      SELECT b.name
      FROM user_badges ub
      JOIN badges b ON b.id = ub.badge_id
      WHERE ub.user_id = ${Number(userRow.id)}
      ORDER BY ub.awarded_at DESC;
    `).catch(() => [])
    const badges = extractRows(badgesRes).map((b: any) => String(b.name)).filter(Boolean)

    return {
      success: true,
      data: {
        xp: totalXp,
        pulseBalance: Number(wallet?.pulse_balance ?? userRow.pulse_balance ?? 0),
        level: meta.level,
        rankTitle: meta.rankTitle,
        nextLevelXp: meta.nextLevelXp,
        badges: badges.length > 0 ? badges : ['Developer Member']
      }
    }
  } catch (err: any) {
    console.error('[DKP GAMIFICATION ERROR]:', err)
    return { success: true, data: { xp: 0, level: 1, rankTitle: 'KERNEL INITIATE', nextLevelXp: 500, badges: [] } }
  }
})