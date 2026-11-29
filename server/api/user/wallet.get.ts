// server/api/user/wallet.get.ts
import { defineEventHandler, getQuery, createError } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { extractDkpUserFromEvent } from '~~/server/utils/session'
import {
  ensureDkpGamificationSchema,
  ensureUserWallet,
  XP_PACKS_CATALOG,
  XP_RULES_V2
} from '~~/server/utils/dkpGamification'

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

export default defineEventHandler(async (event) => {
  const db = await getDb()
  if (!db) throw createError({ statusCode: 500, statusMessage: 'Database Neon non disponibile.' })

  await ensureDkpGamificationSchema(db)

  const query = getQuery(event)
  const sessionUser = extractDkpUserFromEvent(event)
  const userId = Number(query.userId || sessionUser?.id || 0)

  if (!userId) {
    return {
      success: true,
      authenticated: false,
      wallet: { xp_balance: 0, earned_xp: 0, purchased_xp: 0 },
      transactions: [],
      badges: [],
      streak: { current_streak: 0, longest_streak: 0 },
      packs: XP_PACKS_CATALOG,
      rules: XP_RULES_V2
    }
  }

  const wallet = await ensureUserWallet(db, userId)

  const [txRes, badgesRes, streakRes] = await Promise.all([
    db.execute(sql`
      SELECT
        id,
        action,
        points,
        COALESCE(source_type, CASE WHEN action ILIKE '%[SHOP%' THEN 'purchased' ELSE 'earned' END) AS source_type,
        created_at
      FROM xp_transactions
      WHERE user_id = ${userId}
      ORDER BY id DESC
      LIMIT 50;
    `).catch(() => []),
    db.execute(sql`
      SELECT
        ub.id,
        ub.awarded_at,
        ub.is_unique,
        ub.reason,
        b.slug,
        b.name,
        b.description,
        b.icon_svg,
        b.color_tone,
        b.serial_number
      FROM user_badges ub
      JOIN badges b ON b.id = ub.badge_id
      WHERE ub.user_id = ${userId}
      ORDER BY ub.is_unique DESC, ub.awarded_at DESC;
    `).catch(() => []),
    db.execute(sql`
      SELECT current_streak, longest_streak, last_active_date
      FROM user_streaks
      WHERE user_id = ${userId}
      LIMIT 1;
    `).catch(() => [])
  ])

  return {
    success: true,
    authenticated: true,
    wallet: wallet || { xp_balance: 0, earned_xp: 0, purchased_xp: 0 },
    transactions: extractRows(txRes),
    badges: extractRows(badgesRes),
    streak: extractRows(streakRes)[0] || { current_streak: 0, longest_streak: 0 },
    packs: XP_PACKS_CATALOG,
    rules: XP_RULES_V2
  }
})