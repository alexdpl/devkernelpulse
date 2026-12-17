// server/api/admin/ads/campaigns.get.ts
import { defineEventHandler, createError, type H3Event } from 'h3'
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

  const db = await getDb()
  if (!db) {
    throw createError({ statusCode: 500, statusMessage: 'Database Neon Pure-SQL non disponibile.' })
  }

  await DkpAdsService.ensureSchema(db)

  const rows = extractRows(
    await db.execute(sql`
      SELECT *
      FROM dkp_ads_campaigns
      ORDER BY created_at DESC, id DESC
      LIMIT 500;
    `)
  )

  const campaigns = rows.map((r: any) => {
    const impressions = Number(r.impressions_count || 0)
    const clicks = Number(r.clicks_count || 0)
    const ctr = impressions > 0 ? Number(((clicks / impressions) * 100).toFixed(2)) : 0

    return {
      id: String(r.id),
      title: String(r.title),
      tagline: String(r.tagline),
      badge: String(r.badge || 'SPONSORED'),
      categoryTag: String(r.category_tag || r.badge || ''),
      campaignKind: String(r.campaign_kind || '').toLowerCase() === 'affiliate' ? 'affiliate' : 'sponsored',
      ctaText: String(r.cta_text || 'Scopri di più'),
      targetUrl: String(r.target_url),
      isInternal: Boolean(r.is_internal),
      placement: String(r.placement || 'nodeTalks'),
      tier: String(r.tier || 'PRO_NODE'),
      accentColor: String(r.accent_color || 'sky'),
      buyerName: String(r.buyer_name || 'DKP Internal'),
      buyerEmail: String(r.buyer_email || ''),
      pricePaidCents: Number(r.price_paid_cents || 0),
      impressionsCount: impressions,
      clicksCount: clicks,
      ctr,
      maxImpressions: r.max_impressions !== null ? Number(r.max_impressions) : null,
      status: String(r.status || 'active'),
      createdAt: r.created_at,
      expiresAt: r.expires_at
    }
  })

  const stats = campaigns.reduce(
    (acc, c) => {
      if (c.status === 'active') acc.activeCount += 1
      acc.totalImpressions += c.impressionsCount
      acc.totalClicks += c.clicksCount
      acc.totalRevenueCents += c.pricePaidCents
      return acc
    },
    { activeCount: 0, totalImpressions: 0, totalClicks: 0, totalRevenueCents: 0 }
  )

  return {
    success: true,
    campaigns,
    stats
  }
})