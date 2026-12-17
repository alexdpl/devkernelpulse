// server/api/ads/manage.get.ts
import { defineEventHandler, getQuery, setResponseHeaders, createError, type H3Event } from 'h3'
import { getDb } from '~~/server/utils/db'
import { DkpAdsService } from '~~/server/utils/dkpAdsService'
import { extractDkpUserFromEvent } from '~~/server/utils/session'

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
  setResponseHeaders(event, {
    'X-Cloud-Region': 'europe-west4',
    'Cache-Control': 'no-cache, no-store, must-revalidate'
  })

  const session = getVerifiedAdsSession(event)
  if (!session) {
    throw createError({ statusCode: 401, statusMessage: 'Autenticazione richiesta.' })
  }

  const query = getQuery(event)
  const requestedScope = String(query.scope || '').toLowerCase() === 'mine' ? 'mine' : 'all'
  const buyerName = session.isAdmin ? String(query.buyer || session.username || '').trim() : session.username
  const buyerEmail = session.isAdmin ? String(query.email || session.email || '').trim().toLowerCase() : session.email
  const scope = session.isAdmin ? requestedScope : 'mine'

  try {
    const db = await getDb()
    if (!db) {
      return { success: false, error: 'Connessione Neon DB non disponibile.', data: [] }
    }

    const { campaigns, diagnostics } = await DkpAdsService.listCampaigns(db, {
      buyerName,
      buyerEmail,
      isAdmin: session.isAdmin,
      scope
    })

    return {
      success: true,
      data: campaigns,
      diagnostics
    }
  } catch (err: any) {
    console.error('❌ Errore /api/ads/manage:', err?.message || err)
    return {
      success: false,
      error: err?.message || 'Errore query dkp_ads_campaigns',
      data: []
    }
  }
})