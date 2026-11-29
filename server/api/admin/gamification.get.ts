// server/api/admin/gamification.get.ts
import { defineEventHandler, createError } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { verifyAdminOrCronAuth } from '~~/server/utils/cronAuth'
import { ensureDkpGamificationSchema } from '~~/server/utils/dkpGamification'

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

export default defineEventHandler(async (event) => {
  const db = await getDb()
  if (!db) throw createError({ statusCode: 500, statusMessage: 'Database offline' })

  await verifyAdminOrCronAuth(event, db)
  await ensureDkpGamificationSchema(db)

  const [usersRes, badgesRes, questsRes, txRes, foundingCountRes] = await Promise.all([
    db.execute(sql`
      SELECT id, username, email, role, COALESCE(xp, 0) AS xp, badges
      FROM users
      ORDER BY id ASC
      LIMIT 200;
    `),
    db.execute(sql`
      SELECT b.*, COUNT(ub.id)::int AS assigned_count
      FROM badges b
      LEFT JOIN user_badges ub ON ub.badge_id = b.id
      WHERE b.slug NOT LIKE 'founding-member-%'
      GROUP BY b.id
      ORDER BY b.id ASC;
    `),
    db.execute(sql`
      SELECT q.*, COUNT(uq.id)::int AS completed_count
      FROM quests q
      LEFT JOIN user_quests uq ON uq.quest_id = q.id
      GROUP BY q.id
      ORDER BY q.id ASC;
    `),
    db.execute(sql`
      SELECT t.id, t.user_id, u.username, t.action, t.points, t.source_type, t.created_at
      FROM xp_transactions t
      LEFT JOIN users u ON u.id = t.user_id
      ORDER BY t.id DESC
      LIMIT 30;
    `),
    db.execute(sql`
      SELECT COUNT(*)::int AS total
      FROM user_badges ub
      JOIN badges b ON b.id = ub.badge_id
      WHERE b.slug LIKE 'founding-member-%';
    `)
  ])

  return {
    success: true,
    users: extractRows(usersRes),
    badges: extractRows(badgesRes),
    quests: extractRows(questsRes),
    recentTransactions: extractRows(txRes),
    foundingAssignedCount: Number(extractRows(foundingCountRes)[0]?.total || 0)
  }
})