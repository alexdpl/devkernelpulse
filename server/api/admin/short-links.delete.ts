// server/api/admin/short-links.delete.ts
import { defineEventHandler, getQuery, getRequestHeader, createError } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { extractDkpUserFromEvent } from '~~/server/utils/session'

function assertAdminAccess(event: any) {
  const masterKey = String(process.env.DKP_ADMIN_MASTER_KEY || '').trim()
  const authHeader = getRequestHeader(event, 'authorization') || ''
  const apiKeyHeader = getRequestHeader(event, 'x-api-key') || ''

  if (masterKey && (apiKeyHeader === masterKey || authHeader === `Bearer ${masterKey}`)) {
    return
  }

  const user = extractDkpUserFromEvent(event)
  const role = String(user?.role || '').toUpperCase()
  const isAdmin =
    Boolean(user) &&
    (String(user?.username || '').toLowerCase() === 'alexdpl' ||
      role === 'ADMIN' ||
      role === 'SUPERADMIN' ||
      user?.isAdmin === true)

  if (!isAdmin) {
    throw createError({ statusCode: 401, statusMessage: 'Accesso riservato agli amministratori DKP.' })
  }
}

export default defineEventHandler(async (event) => {
  assertAdminAccess(event)

  const query = getQuery(event)
  const slug = String(query.slug || '').trim().toLowerCase()

  if (!slug) {
    throw createError({ statusCode: 400, statusMessage: 'Parametro slug mancante.' })
  }

  const db = await getDb()
  if (!db) {
    throw createError({ statusCode: 500, statusMessage: 'Database Neon non disponibile.' })
  }

  await db.execute(sql`DELETE FROM dkp_short_links WHERE slug = ${slug};`)
  return { success: true, deletedSlug: slug }
})