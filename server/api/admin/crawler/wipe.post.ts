import { defineEventHandler, readBody, createError, setResponseHeader } from 'h3'
import { sql } from 'drizzle-orm'
import { queryRows } from '~~/server/utils/pureSql'

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'X-DKP-Version', 'v2.7.0-PURE-SQL-NEXT')

  const body = await readBody<{ confirm?: string }>(event)
  if (body?.confirm !== 'WIPE_HN_STORIES') {
    throw createError({ statusCode: 400, statusMessage: 'Missing confirmation token WIPE_HN_STORIES' })
  }

  await queryRows(sql`TRUNCATE TABLE hn_stories RESTART IDENTITY CASCADE`)

  return { ok: true, version: 'v2.7.0-PURE-SQL-NEXT', wiped: 'hn_stories' }
})