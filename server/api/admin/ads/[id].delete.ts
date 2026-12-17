// server/api/admin/ads/[id].delete.ts
import { defineEventHandler, getRouterParam, createError, type H3Event } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '../../../utils/db'
import { DkpAdsService } from '../../../utils/dkpAdsService'
import { extractDkpUserFromEvent } from '../../../utils/session'

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

function requireAdminSession(event: H3Event) {
  const verified = extractDkpUserFromEvent(event)
  if (!verified || !Number.isSafeInteger(Number(verified.id)) || Number(verified.id) <= 0) {
    throw createError({ statusCode: 401, statusMessage: 'Autenticazione richiesta.' })
  }
  const username = String(verified.username || '').trim()
  const role = String(verified.role || 'user').trim().toLowerCase()
  const isAdmin = role === 'admin' || username.toLowerCase() === 'alexdpl'
  if (!isAdmin) {
    throw createError({ statusCode: 403, statusMessage: 'Accesso riservato agli amministratori.' })
  }
  return { id: Number(verified.id), username, role, isAdmin }
}

export default defineEventHandler(async (event) => {
  requireAdminSession(event)

  const id = String(getRouterParam(event, 'id') || '').trim()
  if (!id) {
    throw createError({ statusCode: 400, statusMessage: 'ID campagna mancante.' })
  }

  const db = await getDb()
  if (!db) {
    throw createError({ statusCode: 500, statusMessage: 'Database non disponibile.' })
  }

  await DkpAdsService.ensureSchema(db)

  const deleted = extractRows(
    await db.execute(sql`DELETE FROM dkp_ads_campaigns WHERE id = ${id} RETURNING id;`)
  )

  if (deleted.length === 0) {
    throw createError({ statusCode: 404, statusMessage: 'Campagna non trovata.' })
  }

  return { success: true, deletedId: id }
})