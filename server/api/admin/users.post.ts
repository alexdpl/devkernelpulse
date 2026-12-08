import { defineEventHandler, readBody, createError, setResponseHeader } from 'h3'
import { sql } from 'drizzle-orm'
import { queryRows } from '~~/server/utils/pureSql'

const ALLOWED_ROLES = new Set(['user', 'moderator', 'admin'])

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'X-DKP-Version', 'v2.7.0-PURE-SQL-NEXT')

  const { userId, role } = await readBody<{ userId?: string; role?: string }>(event)
  const normalizedRole = role?.toLowerCase().trim()

  if (!userId || !normalizedRole || !ALLOWED_ROLES.has(normalizedRole)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid userId or role' })
  }

  const currentAdmin = event.context.adminUser
  if (currentAdmin?.id === userId && normalizedRole !== 'admin') {
    throw createError({ statusCode: 400, statusMessage: 'Cannot demote your own active admin account' })
  }

  const rows = await queryRows(sql`
    UPDATE users
    SET role = ${normalizedRole}, updated_at = NOW()
    WHERE id = ${userId}
    RETURNING id, email, username, role
  `)

  if (!rows[0]) {
    throw createError({ statusCode: 404, statusMessage: 'User not found' })
  }

  return { ok: true, version: 'v2.7.0-PURE-SQL-NEXT', user: rows[0] }
})