import { defineEventHandler, getQuery } from 'h3'
import { getDb } from '~~/server/utils/db'
import { verifyAdminOrCronAuth } from '~~/server/utils/cronAuth'
import { runSentinelSweep } from '~~/server/utils/sentinelNetwork'

export default defineEventHandler(async (event) => {
  const db = await getDb()
  await verifyAdminOrCronAuth(event, db)
  const q = getQuery(event)
  return await runSentinelSweep({
    recipientEmail: q.to ? String(q.to) : undefined,
    triggerSource: q.triggerSource ? String(q.triggerSource) : 'github-actions-cron'
  })
})