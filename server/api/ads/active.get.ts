// server/api/ads/active.get.ts
import { defineEventHandler, getQuery } from 'h3'
import { getDb } from '../../utils/db'
import { DkpAdsService, type AdPlacement } from '../../utils/dkpAdsService'

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const placement = String(query.placement || 'global') as AdPlacement
  const mode = String(query.mode || '').trim().toLowerCase()
  const isCatalogMode = mode === 'catalog'

  const topic = String(query.topic || '').trim()
  const singleTag = String(query.tag || '').trim()
  const rawTags = String(query.tags || '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
  const mergedTags = Array.from(new Set([...(singleTag ? [singleTag] : []), ...rawTags]))

  const excludeIds = String(query.exclude || '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean)

  const seedRaw = query.r ?? query.seed
  const seed = seedRaw !== undefined && seedRaw !== '' ? String(seedRaw) : 0
  const maxLimit = isCatalogMode ? 500 : 50
  const limit = Math.max(1, Math.min(maxLimit, Number(query.limit || (isCatalogMode ? 500 : 3))))

  let db: any = null
  try {
    db = await getDb()
  } catch {
    db = null
  }

  const { items, meta } = isCatalogMode
    ? await (async () => {
        const allItems = await DkpAdsService.loadActivePool(db, placement, true, limit, 'affiliate')
        return {
          items: allItems,
          meta: {
            totalCatalog: allItems.length,
            matchedCount: allItems.length,
            detectedTopic: null,
            usedFallback: false,
            limit
          }
        }
      })()
    : await DkpAdsService.serveContextual(db, {
        placement,
        topic: topic || singleTag,
        tags: mergedTags,
        limit,
        excludeIds,
        seed,
        campaignKind: 'affiliate'
      })

  const unifiedAds = items.map((c) => ({
    ...c,
    snippet: c.cleanSnippet || c.tagline,
    url: c.targetUrl,
    tag: c.topicLabel || c.categoryTag || c.badge || 'LETTURA TECNICA',
    sourceLabel: c.sourceLabel || (c.isInternal ? 'DKP' : c.isAmazon ? 'Amazon' : 'Partner'),
    provider: c.buyerEmail || c.buyerName || 'DevKernelPulse'
  }))

  return {
    success: true,
    ok: true,
    circuit: 'DKP-ADS-v3.1.0-SEPARATED',
    meta,
    ads: unifiedAds,
    data: unifiedAds,
    campaigns: unifiedAds
  }
})