// server/api/user/ads/[id].delete.ts
import { defineEventHandler, getRouterParam, createError, type H3Event } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { DkpAdsService } from '~~/server/utils/dkpAdsService'
import { extractDkpUserFromEvent } from '~~/server/utils/session'

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

function getVerifiedAdsSession(event: H3Event) {
  const verified = extractDkpUserFromEvent(event)
  if (!verified || !Number.isSafeInteger(Number(verified.id)) || Number(verified.id) <= 0) {
    return null
  }
  const username = String(verified.username || '').trim()
  const email = String((verified as any)?.email || '').trim().toLowerCase()
  const role = String(verified.role || 'user').trim().toLowerCase()
  const isAdmin = role === 'admin' || username.toLowerCase() === 'alexdpl'
  return { id: Number(verified.id), username, email, role, isAdmin }
}

export default defineEventHandler(async (event) => {
  const session = getVerifiedAdsSession(event)
  if (!session) {
    throw createError({ statusCode: 401, statusMessage: 'Autenticazione richiesta.' })
  }

  const id = String(getRouterParam(event, 'id') || '').trim()
  if (!id) {
    throw createError({ statusCode: 400, statusMessage: 'ID campagna mancante.' })
  }

  const db = await getDb()
  if (!db) {
    throw createError({ statusCode: 500, statusMessage: 'Database non disponibile.' })
  }

  await DkpAdsService.ensureSchema(db)

  const existing = extractRows(
    await db.execute(sql`SELECT id, buyer_name, buyer_email FROM dkp_ads_campaigns WHERE id = ${id} LIMIT 1;`)
  )[0]

  if (!existing) {
    throw createError({ statusCode: 404, statusMessage: 'Campagna non trovata.' })
  }

  const isOwner =
    (session.username !== '' && String(existing.buyer_name || '').trim().toLowerCase() === session.username.toLowerCase()) ||
    (session.email !== '' && String(existing.buyer_email || '').trim().toLowerCase() === session.email.toLowerCase())

  if (!session.isAdmin && !isOwner) {
    throw createError({ statusCode: 403, statusMessage: 'Non hai i permessi per eliminare questa inserzione.' })
  }

  await db.execute(sql`DELETE FROM dkp_ads_campaigns WHERE id = ${id};`)

  return {
    success: true,
    deletedId: id
  }
})