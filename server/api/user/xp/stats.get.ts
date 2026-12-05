// server/api/user/xp/stats.get.ts
import { defineEventHandler, getCookie, setResponseHeader } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { extractDkpUserFromEvent } from '~~/server/utils/session'

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store, no-cache, must-revalidate')
  const db = await getDb()
  if (!db) {
    return { success: true, stats: { xp: 0, level: 'COMMUNITY MEMBER', nextLevelXp: 500, progress: 0 } }
  }

  try {
    const sessionUser = extractDkpUserFromEvent(event)
    const cookieUsername = getCookie(event, 'dkp_user') || ''

    const res = sessionUser?.id
      ? await db.execute(sql`
          SELECT COALESCE(w.xp_balance, u.xp, 0) AS xp, u.rank_tier AS "rankTier"
          FROM users u
          LEFT JOIN wallet w ON w.user_id = u.id
          WHERE u.id = ${Number(sessionUser.id)}
          LIMIT 1;
        `)
      : await db.execute(sql`
          SELECT COALESCE(w.xp_balance, u.xp, 0) AS xp, u.rank_tier AS "rankTier"
          FROM users u
          LEFT JOIN wallet w ON w.user_id = u.id
          WHERE LOWER(u.username) = LOWER(${cookieUsername || 'alexdpl'})
          LIMIT 1;
        `)

    const row = extractRows(res)[0]
    const totalXp = Number(row?.xp ?? 0)

    let levelName = row?.rankTier || 'S-TIER ARCHITECT'
    let nextLevelXp = 25000

    if (totalXp < 500) {
      levelName = 'COMMUNITY MEMBER'
      nextLevelXp = 500
    } else if (totalXp < 2000) {
      levelName = 'VERIFIED BUILDER'
      nextLevelXp = 2000
    } else if (totalXp < 5000) {
      levelName = 'CORE PIONEER'
      nextLevelXp = 5000
    } else if (totalXp < 10000) {
      levelName = 'PULSE ARCHITECT'
      nextLevelXp = 10000
    }

    const progress = Math.min(100, Math.floor((totalXp / nextLevelXp) * 100))

    return {
      success: true,
      stats: {
        xp: totalXp,
        level: levelName,
        nextLevelXp,
        progress
      }
    }
  } catch {
    return {
      success: true,
      stats: { xp: 0, level: 'COMMUNITY MEMBER', nextLevelXp: 500, progress: 0 }
    }
  }
})
