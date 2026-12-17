// server/api/ads/purchase.post.ts
import { defineEventHandler, readBody, createError } from 'h3'
import { getDb } from '~~/server/utils/db'
import { parseSessionUser } from '~~/server/utils/dkpComments'
import { DkpAdsService } from '~~/server/utils/dkpAdsService'

export default defineEventHandler(async (event) => {
  const session = parseSessionUser(event)
  if (!session) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Autenticazione richiesta per creare campagne o link.'
    })
  }

  const isOwnerOrAdmin =
    session.isAdmin ||
    String(session.role || '').trim().toLowerCase() === 'admin' ||
    String(session.username || '').trim().toLowerCase() === 'alexdpl'

  if (!isOwnerOrAdmin) {
    throw createError({
      statusCode: 403,
      statusMessage: 'Solo gli amministratori possono attivare campagne dirette. Per promuovere il tuo business utilizza il flusso di acquisto dedicato.'
    })
  }

  const body = await readBody(event).catch(() => ({}))

  const title = String(body?.title || '').trim()
  const targetUrl = String(body?.targetUrl || '').trim()

  if (!title || !targetUrl) {
    throw createError({ statusCode: 400, statusMessage: 'Titolo e URL di destinazione sono obbligatori.' })
  }

  const db = await getDb()
  if (!db) {
    throw createError({ statusCode: 503, statusMessage: 'Database Neon non disponibile.' })
  }

  const requestedKind = String(body?.campaignKind || '').trim().toLowerCase()
  const rawCategoryTag = String(body?.categoryTag || '').trim().toUpperCase()
  const isAmazonTarget = /(?:amazon\.|amzn\.|link\.amazon)/i.test(targetUrl)

  const resolvedKind: 'affiliate' | 'sponsored' =
    requestedKind === 'affiliate'
      ? 'affiliate'
      : requestedKind === 'sponsored'
        ? 'sponsored'
        : (rawCategoryTag === 'LIBRI AMAZON' || isAmazonTarget)
          ? 'affiliate'
          : 'sponsored'

  const finalCategoryTag = rawCategoryTag || (resolvedKind === 'affiliate' ? 'LIBRI AMAZON' : 'SPONSORED')
  const finalCta = String(body?.ctaText || (resolvedKind === 'affiliate' ? 'Vedi su Amazon' : 'Scopri di più')).trim()
  const finalTagline = String(
    body?.tagline ||
    body?.snippet ||
    (resolvedKind === 'affiliate'
      ? 'Lettura tecnica consigliata dalla redazione DevKernelPulse.'
      : 'Soluzione partner sul circuito DevKernelPulse.')
  ).trim()

  const rawMaxClicks = Number(body?.maxClicks)
  const maxClicks = Number.isFinite(rawMaxClicks) && rawMaxClicks >= 10 ? Math.floor(rawMaxClicks) : 100
  const rawMaxImpressions = Number(body?.maxImpressions)
  const maxImpressions = Number.isFinite(rawMaxImpressions) && rawMaxImpressions >= 1000 ? Math.floor(rawMaxImpressions) : 25000

  const campaign = await DkpAdsService.createPaidCampaign(db, {
    campaignKind: resolvedKind,
    title,
    tagline: finalTagline,
    badge: String(body?.badge || 'SPONSORED').trim().toUpperCase(),
    categoryTag: finalCategoryTag,
    ctaText: finalCta,
    targetUrl,
    placement: body?.placement || 'global',
    tier: body?.tier,
    billingModel: body?.billingModel || 'CLICKS',
    maxClicks,
    maxImpressions,
    accentColor: body?.accentColor || (resolvedKind === 'affiliate' ? 'amber' : 'emerald'),
    buyerName: String(body?.buyerName || session.username || 'alexdpl').trim(),
    buyerEmail: String(body?.buyerEmail || 'admin@devkernelpulse.org').trim()
  })

  return {
    success: true,
    campaign
  }
})