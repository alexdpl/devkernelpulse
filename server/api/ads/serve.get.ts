// server/api/ads/serve.get.ts
import { defineEventHandler, getQuery } from 'h3'
import { getDb } from '../../utils/db'
import { DkpAdsService, type AdPlacement } from '../../utils/dkpAdsService'

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const placement = String(query.placement || 'nodeTalks') as AdPlacement
  const limit = Math.max(1, Math.min(6, Number(query.limit || 3)))

  let db: any = null
  try {
    db = await getDb()
  } catch {
    db = null
  }

  const { items, activeSponsoredCount } = await DkpAdsService.serveSponsoredBatch(db, placement, limit)

  return {
    success: true,
    ok: true,
    circuit: 'DKP-ADS-v3.1.0-SEPARATED',
    activeSponsoredCount,
    hasPaidCampaigns: activeSponsoredCount > 0,
    data: items,
    campaigns: items,
    campaign: items[0] || null
  }
})