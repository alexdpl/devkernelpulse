import { defineEventHandler, setResponseHeader } from 'h3'
import { sql } from 'drizzle-orm'
import { queryRows } from '~~/server/utils/pureSql'

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'X-DKP-Version', 'v2.7.0-PURE-SQL-NEXT')

  const deletedDuplicates = await queryRows<{ id: number }>(sql`
    DELETE FROM hn_stories a
    USING hn_stories b
    WHERE a.id > b.id
      AND a.url IS NOT NULL
      AND a.url <> ''
      AND a.url = b.url
    RETURNING a.id
  `)

  let purgedOldLogs = 0
  try {
    const deletedLogs = await queryRows<{ id: number }>(sql`
      DELETE FROM ingestion_logs
      WHERE created_at < NOW() - INTERVAL '14 days'
      RETURNING id
    `)
    purgedOldLogs = deletedLogs.length
  } catch {}

  return {
    ok: true,
    version: 'v2.7.0-PURE-SQL-NEXT',
    purgedDuplicates: deletedDuplicates.length,
    purgedOldLogs
  }
})