// server/api/quests/index.get.ts
import { defineEventHandler, createError } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { extractDkpUserFromEvent } from '~~/server/utils/session'
import { ensureDkpGamificationSchema } from '~~/server/utils/dkpGamification'

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

export default defineEventHandler(async (event) => {
  const db = await getDb()
  if (!db) throw createError({ statusCode: 500, statusMessage: 'Database Neon non disponibile.' })

  await ensureDkpGamificationSchema(db)
  const sessionUser = extractDkpUserFromEvent(event)
  const userId = Number(sessionUser?.id || 0)

  const qRes = await db.execute(sql`
    SELECT
      q.id,
      q.slug,
      q.title,
      q.description,
      q.xp_reward,
      q.badge_slug,
      q.quest_type,
      q.action_url,
      (q.secret_code IS NOT NULL AND q.secret_code <> '') AS requires_secret_code,
      CASE WHEN uq.id IS NOT NULL THEN TRUE ELSE FALSE END AS completed,
      uq.completed_at
    FROM quests q
    LEFT JOIN user_quests uq ON uq.quest_id = q.id AND uq.user_id = ${userId}
    WHERE q.is_active = TRUE
    ORDER BY q.id ASC;
  `)

  return {
    success: true,
    authenticated: userId > 0,
    quests: extractRows(qRes)
  }
})