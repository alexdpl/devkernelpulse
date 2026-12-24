// server/api/admin/gamification.get.ts
import { defineEventHandler, createError, setResponseHeader } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { extractDkpUserFromEvent } from '~~/server/utils/session'
import { ensureDkpGamificationSchema } from '~~/server/utils/dkpGamification'
import { isServerSuperAdmin } from '~~/server/utils/rbac'

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store, no-cache, must-revalidate')

  const db = await getDb()
  if (!db) throw createError({ statusCode: 500, statusMessage: 'Database Neon non disponibile.' })

  const sessionUser = extractDkpUserFromEvent(event)
  const isAdmin = isServerSuperAdmin(sessionUser)

  if (!isAdmin) {
    throw createError({ statusCode: 403, statusMessage: 'Accesso riservato agli amministratori DKP.' })
  }

  await ensureDkpGamificationSchema(db)

  const usersRes = await db.execute(sql`
    SELECT
      u.id,
      u.username,
      COALESCE(w.xp_balance, u.xp, 0) AS xp,
      COALESCE(w.pulse_balance, u.pulse_balance, 0) AS pulse_balance,
      COALESCE(u.badges, '[]'::jsonb) AS badges
    FROM users u
    LEFT JOIN wallet w ON w.user_id = u.id
    WHERE COALESCE(u.is_bot, FALSE) = FALSE
    ORDER BY u.id ASC
    LIMIT 200;
  `)

  const badgesRes = await db.execute(sql`
    SELECT
      b.*,
      (SELECT COUNT(*)::int FROM user_badges ub WHERE ub.badge_id = b.id) AS assigned_count
    FROM badges b
    WHERE b.is_unique = FALSE
    ORDER BY b.id ASC;
  `)

  const foundingCountRes = await db.execute(sql`
    SELECT COUNT(*)::int AS count
    FROM user_badges ub
    JOIN badges b ON b.id = ub.badge_id
    WHERE b.trigger_rule = 'FOUNDING_MEMBER';
  `)

  const questsRes = await db.execute(sql`
    SELECT
      q.*,
      (SELECT COUNT(*)::int FROM user_quests uq WHERE uq.quest_id = q.id) AS completed_count
    FROM quests q
    ORDER BY q.id ASC;
  `)

  const bountiesRes = await db.execute(sql`
    SELECT
      bo.*,
      (SELECT COUNT(*)::int FROM user_bounties ub WHERE ub.bounty_id = bo.id) AS redeemed_count
    FROM dkp_reward_items bo
    ORDER BY bo.id ASC;
  `)

  const txRes = await db.execute(sql`
    SELECT
      t.id,
      t.user_id,
      u.username,
      t.action,
      t.points,
      COALESCE(t.currency, 'XP') AS currency,
      COALESCE(t.source_type, 'earned') AS source_type
    FROM xp_transactions t
    LEFT JOIN users u ON u.id = t.user_id
    ORDER BY t.id DESC
    LIMIT 30;
  `)

  return {
    success: true,
    users: extractRows(usersRes),
    badges: extractRows(badgesRes),
    quests: extractRows(questsRes),
    dkp_bounties: extractRows(bountiesRes),
    reward_items: extractRows(bountiesRes),
    foundingAssignedCount: Number(extractRows(foundingCountRes)[0]?.count || 0),
    recentTransactions: extractRows(txRes)
  }
})