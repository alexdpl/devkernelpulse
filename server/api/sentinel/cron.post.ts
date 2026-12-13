// server/api/sentinel/cron.post.ts
import { defineEventHandler, getQuery, readBody } from 'h3'
import { getDb } from '~~/server/utils/db'
import { verifyAdminOrCronAuth } from '~~/server/utils/cronAuth'
import { runSentinelSweep } from '~~/server/utils/sentinelNetwork'

export default defineEventHandler(async (event) => {
  const db = await getDb()
  await verifyAdminOrCronAuth(event, db)

  const query = getQuery(event)
  const body = await readBody(event).catch(() => ({}))
  const recipientEmail = body?.to || query.to ? String(body?.to || query.to) : undefined
  const triggerSource = body?.triggerSource ? String(body.triggerSource) : 'admin-live-scan'

  return await runSentinelSweep({
    recipientEmail,
    triggerSource
  })
})