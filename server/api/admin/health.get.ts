import { defineEventHandler, setResponseHeader } from 'h3'
import { sql } from 'drizzle-orm'
import { queryRows } from '~~/server/utils/pureSql'

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'X-DKP-Version', 'v2.7.0-PURE-SQL-NEXT')

  const start = performance.now()
  await queryRows(sql`SELECT 1`)
  const dbLatencyMs = Math.round((performance.now() - start) * 100) / 100

  return {
    ok: true,
    status: 'healthy',
    version: 'v2.7.0-PURE-SQL-NEXT',
    dbLatencyMs,
    timestamp: new Date().toISOString()
  }
})