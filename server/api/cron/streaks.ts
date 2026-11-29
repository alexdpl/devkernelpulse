// server/api/cron/streaks.ts
import { defineEventHandler, createError } from 'h3'
import { getDb } from '~~/server/utils/db'
import { verifyAdminOrCronAuth } from '~~/server/utils/cronAuth'
import { processDailyStreaksCron } from '~~/server/utils/dkpGamification'

export default defineEventHandler(async (event) => {
  const db = await getDb()
  if (!db) throw createError({ statusCode: 500, statusMessage: 'Database Neon non disponibile.' })

  await verifyAdminOrCronAuth(event, db)
  const result = await processDailyStreaksCron(db)

  return {
    success: true,
    ...result
  }
})