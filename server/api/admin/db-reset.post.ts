import { defineEventHandler, readBody, createError, setResponseHeader } from 'h3'
import { sql } from 'drizzle-orm'
import { queryRows } from '~~/server/utils/pureSql'

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'X-DKP-Version', 'v2.7.0-PURE-SQL-NEXT')

  const body = await readBody<{ confirm?: string }>(event)
  if (body?.confirm !== 'RESET_DB_CONFIRMED') {
    throw createError({ statusCode: 400, statusMessage: 'Missing confirmation token RESET_DB_CONFIRMED' })
  }

  await queryRows(sql`DELETE FROM hn_stories`)

  return { ok: true, version: 'v2.7.0-PURE-SQL-NEXT', cleared: 'hn_stories' }
})