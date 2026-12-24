import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { DkpAdsService } from '~~/server/utils/dkpAdsService'
import { extractDkpUserFromEvent } from '~~/server/utils/session'

export default defineEventHandler(async (event) => {
  const id = decodeURIComponent(String(getRouterParam(event, 'id') || '')).trim()
  if (!id || id.startsWith('house-')) {
    throw createError({ statusCode: 400, statusMessage: 'ID inserzione non valido.' })
  }

  const verified = extractDkpUserFromEvent(event)
  if (!verified || !Number.isSafeInteger(Number(verified.id)) || Number(verified.id) <= 0) {
    throw createError({ statusCode: 401, statusMessage: 'Autenticazione richiesta.' })
  }
  const callerUsername = String(verified.username || '').trim().toLowerCase()
  const callerRole = String(verified.role || '').trim().toUpperCase()
  const isAdmin = callerRole === 'ADMIN' || callerRole === 'SUPERADMIN' || callerRole === 'SUPER_ADMIN'

  const db = await getDb()
  if (!db) {
    throw createError({ statusCode: 503, statusMessage: 'Database Neon non disponibile.' })
  }

  await DkpAdsService.ensureSchema(db)

  const existingRes: any = await db.execute(sql`
    SELECT id, buyer_name AS "buyerName" FROM dkp_ads_campaigns WHERE id = ${id} LIMIT 1;
  `)
  const rows = Array.isArray(existingRes) ? existingRes : (existingRes?.rows || [])
  const existing = rows[0]

  if (!existing) {
    throw createError({ statusCode: 404, statusMessage: 'Inserzione non trovata.' })
  }

  const owner = String(existing.buyerName || '').trim().toLowerCase()
  if (!isAdmin && (!callerUsername || owner !== callerUsername)) {
    throw createError({ statusCode: 403, statusMessage: 'Permessi insufficienti.' })
  }

  const method = event.method.toUpperCase()

  if (method === 'PATCH' || method === 'PUT') {
    const body = await readBody(event).catch(() => ({}))

    if (body?.action === 'topup') {
      const updated = await DkpAdsService.updateCampaign(db, id, {
        type: 'topup',
        addClicks: Number(body?.addClicks ?? 100),
        addImpressions: Number(body?.addImpressions ?? 10000)
      })
      return { success: true, campaign: updated }
    }

    const nextStatus = String(body?.status || 'active').toLowerCase()
    if (nextStatus !== 'active' && nextStatus !== 'paused') {
      throw createError({ statusCode: 400, statusMessage: 'Stato non valido.' })
    }

    const updated = await DkpAdsService.updateCampaign(db, id, {
      type: 'status',
      status: nextStatus
    })

    return { success: true, campaign: updated, status: nextStatus }
  }

  if (method === 'DELETE') {
    await DkpAdsService.deleteCampaign(db, id)
    return { success: true, id }
  }

  throw createError({ statusCode: 405, statusMessage: 'Metodo non consentito.' })
})