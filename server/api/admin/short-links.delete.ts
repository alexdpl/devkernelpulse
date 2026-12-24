// server/api/admin/short-links.delete.ts
import crypto from 'node:crypto'
import { defineEventHandler, getQuery, getRequestHeader, createError } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { extractDkpUserFromEvent } from '~~/server/utils/session'

function timingEqual(a: string, b: string): boolean {
  if (!a || !b) return false
  const bufA = Buffer.from(a, 'utf8')
  const bufB = Buffer.from(b, 'utf8')
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

function assertAdminAccess(event: any) {
  const masterKey = String(process.env.DKP_ADMIN_MASTER_KEY || '').trim()
  const authHeader = getRequestHeader(event, 'authorization') || ''
  const apiKeyHeader = getRequestHeader(event, 'x-api-key') || ''
  const bearer = /^bearer\s+/i.test(authHeader) ? authHeader.replace(/^bearer\s+/i, '').trim() : ''

  if (masterKey.length >= 16 && (timingEqual(apiKeyHeader.trim(), masterKey) || timingEqual(bearer, masterKey))) {
    return
  }

  const user = extractDkpUserFromEvent(event)
  const role = String(user?.role || '').toUpperCase()
  const isAdmin =
    Boolean(user) &&
    (['ADMIN', 'SUPERADMIN', 'SUPER_ADMIN', 'KERNEL_ADMIN'].includes(role) ||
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