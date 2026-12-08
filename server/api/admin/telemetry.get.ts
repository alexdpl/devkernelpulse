import { defineEventHandler, setResponseHeader } from 'h3'
import { sql } from 'drizzle-orm'
import { queryRows, safeCount } from '~~/server/utils/pureSql'

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'X-DKP-Version', 'v2.7.0-PURE-SQL-NEXT')

  let adsCampaigns = 0
  let adsImpressions = 0
  let adsClicks = 0

  try {
    const adsRows = await queryRows<{ total: number; impressions: string; clicks: string }>(sql`
      SELECT
        COUNT(*)::int AS total,
        COALESCE(SUM(impressions_count), 0)::bigint AS impressions,
        COALESCE(SUM(clicks_count), 0)::bigint AS clicks
      FROM dkp_ads_campaigns
    `)
    adsCampaigns = Number(adsRows[0]?.total ?? 0)
    adsImpressions = Number(adsRows[0]?.impressions ?? 0)
    adsClicks = Number(adsRows[0]?.clicks ?? 0)
  } catch {}

  const [stories, vaultLedgerEntries, openBounties] = await Promise.all([
    safeCount(sql`SELECT COUNT(*)::int AS count FROM hn_stories`),
    safeCount(sql`SELECT COUNT(*)::int AS count FROM dkp_vault_ledger`),
    safeCount(sql`SELECT COUNT(*)::int AS count FROM dkp_bounties WHERE status = 'open'`)
  ])

  return {
    ok: true,
    version: 'v2.7.0-PURE-SQL-NEXT',
    metrics: {
      stories,
      adsCampaigns,
      adsImpressions,
      adsClicks,
      vaultLedgerEntries,
      openBounties
    }
  }
})