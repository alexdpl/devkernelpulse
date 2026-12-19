// server/api/admin/metrics-funnel.get.ts
import crypto from 'node:crypto'
import { defineEventHandler, getQuery, getRequestHeader, setResponseHeader, createError } from 'h3'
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
  if (event.context?.adminUser) return
  const masterKey = String(process.env.DKP_ADMIN_MASTER_KEY || '').trim()
  const authHeader = getRequestHeader(event, 'authorization') || ''
  const apiKeyHeader = getRequestHeader(event, 'x-api-key') || ''
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : ''

  if (masterKey && (timingEqual(apiKeyHeader.trim(), masterKey) || timingEqual(bearer, masterKey))) {
    return
  }

  const user = extractDkpUserFromEvent(event)
  const role = String(user?.role || '').toUpperCase()
  const isAdmin =
    Boolean(user) &&
    (String(user?.username || '').toLowerCase() === 'alexdpl' ||
      role === 'ADMIN' ||
      role === 'SUPERADMIN' ||
      user?.isAdmin === true)

  if (!isAdmin) {
    throw createError({ statusCode: 401, statusMessage: 'Accesso riservato agli amministratori DKP.' })
  }
}

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

const SYSTEM_SEED_HASHES = ['sha256_internal_sentinel', 'sha256_ttev_bridge'] as const

export default defineEventHandler(async (event) => {
  assertAdminAccess(event)
  setResponseHeader(event, 'Cache-Control', 'no-store, no-cache, must-revalidate')

  const query = getQuery(event)
  const rawRange = String(query.range || '7d').toLowerCase()
  const range = (['24h', '7d', '30d', 'all'].includes(rawRange) ? rawRange : '7d') as '24h' | '7d' | '30d' | 'all'

  const sinceExpr =
    range === '24h'
      ? sql`NOW() - INTERVAL '24 hours'`
      : range === '7d'
        ? sql`NOW() - INTERVAL '7 days'`
        : range === '30d'
          ? sql`NOW() - INTERVAL '30 days'`
          : null

  const db = await getDb()
  if (!db) {
    throw createError({ statusCode: 500, statusMessage: 'Database Neon non disponibile.' })
  }

  const t0 = Date.now()

  const colRows = extractRows(
    await db.execute(sql`
      SELECT table_name, column_name
      FROM information_schema.columns
      WHERE table_schema = 'public';
    `)
  )
  const schemaMap = new Map<string, Set<string>>()
  for (const r of colRows) {
    const tbl = String(r.table_name)
    if (!schemaMap.has(tbl)) schemaMap.set(tbl, new Set<string>())
    schemaMap.get(tbl)!.add(String(r.column_name))
  }
  const hasTable = (tbl: string) => schemaMap.has(tbl)
  const hasCol = (tbl: string, col: string) => Boolean(schemaMap.get(tbl)?.has(col))

  const warnings: string[] = []
  const safeQuery = async (label: string, q: any) => {
    try {
      return extractRows(await db.execute(q))
    } catch (err: any) {
      warnings.push(`${label}: ${err?.message || 'query error'}`)
      return []
    }
  }

  // 1. REGISTRAZIONI
  const usersHumanFilter = hasCol('users', 'is_bot')
    ? sql`COALESCE(is_bot, FALSE) = FALSE`
    : sql`TRUE`
  const usersSinceFilter = sinceExpr ? sql`AND created_at >= ${sinceExpr}` : sql``

  const usersSummary = hasTable('users')
    ? (await safeQuery('users.summary', sql`
        SELECT
          COUNT(*) FILTER (WHERE ${usersHumanFilter})::int AS "totalAllTime",
          COUNT(*) FILTER (WHERE ${usersHumanFilter} AND created_at >= NOW() - INTERVAL '24 hours')::int AS "last24h",
          COUNT(*) FILTER (WHERE ${usersHumanFilter} AND created_at >= NOW() - INTERVAL '7 days')::int AS "last7d",
          COUNT(*) FILTER (WHERE ${usersHumanFilter} AND created_at >= NOW() - INTERVAL '30 days')::int AS "last30d",
          COUNT(*) FILTER (WHERE ${usersHumanFilter} ${usersSinceFilter})::int AS "inRange"
        FROM users;
      `))[0] || null
    : null

  const usersDaily = hasTable('users')
    ? await safeQuery('users.daily', sql`
        SELECT
          TO_CHAR(DATE_TRUNC('day', created_at), 'YYYY-MM-DD') AS day,
          COUNT(*)::int AS count
        FROM users
        WHERE ${usersHumanFilter}
          AND created_at >= NOW() - INTERVAL '14 days'
        GROUP BY 1
        ORDER BY 1 ASC;
      `)
    : []

  // 2. CHIAVI API & ATTIVAZIONE (esclude chiavi seed di sistema)
  const apiKeysStats = hasTable('api_keys')
    ? (await safeQuery('api_keys.summary', sql`
        SELECT
          COUNT(*)::int AS "totalKeys",
          COUNT(*) FILTER (WHERE ${sinceExpr ? sql`created_at >= ${sinceExpr}` : sql`TRUE`})::int AS "createdInRange",
          COUNT(*) FILTER (WHERE COALESCE(usage_count, 0) > 0 OR last_used_at IS NOT NULL)::int AS "activatedKeys",
          COUNT(DISTINCT user_id) FILTER (WHERE user_id IS NOT NULL)::int AS "usersWithKey",
          COUNT(DISTINCT user_id) FILTER (WHERE user_id IS NOT NULL AND (COALESCE(usage_count, 0) > 0 OR last_used_at IS NOT NULL))::int AS "usersWithActiveKey"
        FROM api_keys;
      `))[0] || null
    : null

  const apiKeysByTier = hasTable('api_keys')
    ? await safeQuery('api_keys.tiers', sql`
        SELECT
          UPPER(COALESCE(role, 'UNKNOWN')) AS tier,
          COUNT(*)::int AS "keysCount",
          COUNT(*) FILTER (WHERE COALESCE(usage_count, 0) > 0 OR last_used_at IS NOT NULL)::int AS "activatedCount"
        FROM api_keys
        GROUP BY 1
        ORDER BY 2 DESC;
      `)
    : []

  let gatewayKeysStats: any = null
  if (hasTable('dkp_api_keys')) {
    const gwRows = await safeQuery('dkp_api_keys.summary', sql`
      SELECT
        COUNT(*) FILTER (WHERE key_hash NOT IN (${SYSTEM_SEED_HASHES[0]}, ${SYSTEM_SEED_HASHES[1]}))::int AS "externalTotal",
        COUNT(*) FILTER (WHERE key_hash NOT IN (${SYSTEM_SEED_HASHES[0]}, ${SYSTEM_SEED_HASHES[1]}) AND ${sinceExpr ? sql`created_at >= ${sinceExpr}` : sql`TRUE`})::int AS "externalCreatedInRange",
        COUNT(*) FILTER (WHERE key_hash NOT IN (${SYSTEM_SEED_HASHES[0]}, ${SYSTEM_SEED_HASHES[1]}) AND COALESCE(requests_count, 0) > 0)::int AS "externalActivated",
        COUNT(*) FILTER (WHERE key_hash IN (${SYSTEM_SEED_HASHES[0]}, ${SYSTEM_SEED_HASHES[1]}))::int AS "systemSeedsExcluded"
      FROM dkp_api_keys;
    `)
    gatewayKeysStats = gwRows[0] || null
  }

  // 3. CHIAMATE API (api_logs)
  let apiCallsSummary: any = null
  let apiTopEndpoints: any[] = []
  if (hasTable('api_logs')) {
    const logsSince = sinceExpr ? sql`WHERE created_at >= ${sinceExpr}` : sql``
    apiCallsSummary = (await safeQuery('api_logs.summary', sql`
      SELECT
        COUNT(*)::int AS "totalCalls",
        COUNT(DISTINCT api_key_id) FILTER (WHERE api_key_id IS NOT NULL)::int AS "activeKeysCalling",
        COUNT(*) FILTER (WHERE status_code >= 400)::int AS "errorCalls",
        ROUND(AVG(latency_ms))::int AS "avgLatencyMs",
        PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY latency_ms) AS "p95LatencyMs"
      FROM api_logs
      ${logsSince};
    `))[0] || null

    if (apiCallsSummary && apiCallsSummary.p95LatencyMs !== null && apiCallsSummary.p95LatencyMs !== undefined) {
      apiCallsSummary.p95LatencyMs = Math.round(Number(apiCallsSummary.p95LatencyMs))
    }

    apiTopEndpoints = await safeQuery('api_logs.top', sql`
      SELECT
        endpoint,
        COUNT(*)::int AS calls,
        COUNT(*) FILTER (WHERE status_code >= 400)::int AS errors,
        ROUND(AVG(latency_ms))::int AS "avgLatencyMs"
      FROM api_logs
      ${logsSince}
      GROUP BY endpoint
      ORDER BY calls DESC
      LIMIT 12;
    `)
  }

  // 4. COMMUNITY / CONTRIBUTI / XP
  const countTable = async (tbl: string, extraWhere = sql`TRUE`) => {
    if (!hasTable(tbl)) return null
    const rangeClause = sinceExpr && hasCol(tbl, 'created_at')
      ? sql`AND created_at >= ${sinceExpr}`
      : sql``
    let row: any[] = []
    if (tbl === 'blog_posts') {
      row = await safeQuery(tbl, sql`SELECT COUNT(*) FILTER (WHERE ${extraWhere})::int AS total, COUNT(*) FILTER (WHERE ${extraWhere} ${rangeClause})::int AS "inRange" FROM blog_posts;`)
    } else if (tbl === 'node_posts') {
      row = await safeQuery(tbl, sql`SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE TRUE ${rangeClause})::int AS "inRange" FROM node_posts;`)
    } else if (tbl === 'node_comments') {
      row = await safeQuery(tbl, sql`SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE TRUE ${rangeClause})::int AS "inRange" FROM node_comments;`)
    } else if (tbl === 'hn_stories') {
      row = await safeQuery(tbl, sql`SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE TRUE ${rangeClause})::int AS "inRange" FROM hn_stories;`)
    } else if (tbl === 'dkp_vault_ledger') {
      row = await safeQuery(tbl, sql`SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE TRUE ${rangeClause})::int AS "inRange" FROM dkp_vault_ledger;`)
    } else if (tbl === 'dkp_bounties') {
      row = await safeQuery(tbl, sql`SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE TRUE ${rangeClause})::int AS "inRange" FROM dkp_bounties;`)
    } else if (tbl === 'dkp_ads_campaigns') {
      row = await safeQuery(tbl, sql`SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE TRUE ${rangeClause})::int AS "inRange" FROM dkp_ads_campaigns;`)
    }
    return row[0] || null
  }

  const blogStatusWhere = hasCol('blog_posts', 'status')
    ? sql`UPPER(COALESCE(status, 'PUBLISHED')) = 'PUBLISHED'`
    : sql`TRUE`

  const [blogCount, nodePostsCount, nodeCommentsCount, storiesCount, vaultCount, bountiesCount, adsCount] =
    await Promise.all([
      countTable('blog_posts', blogStatusWhere),
      countTable('node_posts'),
      countTable('node_comments'),
      countTable('hn_stories'),
      countTable('dkp_vault_ledger'),
      countTable('dkp_bounties'),
      countTable('dkp_ads_campaigns')
    ])

  const xpSummary = hasTable('xp_transactions')
    ? (await safeQuery('xp_transactions.summary', sql`
        SELECT
          COUNT(*)::int AS "txCount",
          COUNT(DISTINCT user_id)::int AS "activeUsers",
          COALESCE(SUM(points) FILTER (WHERE points > 0), 0)::int AS "xpGranted",
          COALESCE(SUM(ABS(points)) FILTER (WHERE points < 0), 0)::int AS "xpSpent"
        FROM xp_transactions
        ${sinceExpr ? sql`WHERE created_at >= ${sinceExpr}` : sql``};
      `))[0] || null
    : null

  // 5. RICAVI REALI (solo ordini pagati, separati per valuta)
  const revenueByCurrency = hasTable('orders')
    ? await safeQuery('orders.revenue', sql`
        SELECT
          UPPER(COALESCE(currency, 'EUR')) AS currency,
          COUNT(*)::int AS "paidOrders",
          COALESCE(SUM(amount), 0)::numeric(12,2)::text AS "grossAmount"
        FROM orders
        WHERE LOWER(status::text) IN ('paid', 'completed', 'succeeded')
          ${sinceExpr ? sql`AND created_at >= ${sinceExpr}` : sql``}
        GROUP BY 1
        ORDER BY 1 ASC;
      `)
    : []

  const ordersStatusBreakdown = hasTable('orders')
    ? await safeQuery('orders.status', sql`
        SELECT
          LOWER(status::text) AS status,
          COUNT(*)::int AS count
        FROM orders
        ${sinceExpr ? sql`WHERE created_at >= ${sinceExpr}` : sql``}
        GROUP BY 1
        ORDER BY 2 DESC;
      `)
    : []

  // 6. CANALI / SHORTLINK (incluso source_clicks se presente)
  const hasSourceClicks = hasCol('dkp_short_links', 'source_clicks')
  const channels = hasTable('dkp_short_links')
    ? await safeQuery(
        'dkp_short_links',
        hasSourceClicks
          ? sql`
              SELECT
                slug,
                category,
                label,
                clicks_count AS "clicksCount",
                COALESCE(source_clicks, '{}'::jsonb) AS "sourceClicks",
                is_affiliate AS "isAffiliate",
                updated_at AS "updatedAt"
              FROM dkp_short_links
              ORDER BY clicks_count DESC, id DESC
              LIMIT 50;
            `
          : sql`
              SELECT
                slug,
                category,
                label,
                clicks_count AS "clicksCount",
                '{}'::jsonb AS "sourceClicks",
                is_affiliate AS "isAffiliate",
                updated_at AS "updatedAt"
              FROM dkp_short_links
              ORDER BY clicks_count DESC, id DESC
              LIMIT 50;
            `
      )
    : []

  // 7. TRAFFICO UMANI vs CRAWLER & CANALI (dkp_funnel_events)
  const hasFunnelEvents = hasTable('dkp_funnel_events')
  let trafficSummary: any = null
  let trafficByChannel: any[] = []
  let topPathsHuman: any[] = []
  let topPathsCrawler: any[] = []

  if (hasFunnelEvents) {
    const fnSince = sinceExpr ? sql`WHERE created_at >= ${sinceExpr}` : sql``
    trafficSummary = (await safeQuery('dkp_funnel_events.summary', sql`
      SELECT
        COUNT(*) FILTER (WHERE event_type = 'page_view' AND visitor_kind = 'human')::int AS "visitsHuman",
        COUNT(*) FILTER (WHERE event_type = 'page_view' AND visitor_kind = 'crawler')::int AS "visitsCrawler",
        COUNT(*) FILTER (WHERE event_type = 'page_view' AND visitor_kind = 'unknown')::int AS "visitsUnknown",
        COUNT(*) FILTER (WHERE event_type = 'shortlink_click')::int AS "shortlinkClicksInRange",
        COUNT(*) FILTER (WHERE event_type = 'signup')::int AS "signupsTracked",
        COUNT(*) FILTER (WHERE event_type = 'api_key_created')::int AS "apiKeysTracked",
        COUNT(*) FILTER (WHERE event_type = 'api_first_call')::int AS "apiFirstCallsTracked"
      FROM dkp_funnel_events
      ${fnSince};
    `))[0] || null

    trafficByChannel = await safeQuery('dkp_funnel_events.channels', sql`
      SELECT
        channel,
        COUNT(*) FILTER (WHERE event_type = 'page_view' AND visitor_kind = 'human')::int AS human,
        COUNT(*) FILTER (WHERE event_type = 'page_view' AND visitor_kind = 'crawler')::int AS crawler,
        COUNT(*) FILTER (WHERE event_type = 'shortlink_click')::int AS "shortlinkClicks",
        COUNT(*) FILTER (WHERE event_type = 'signup')::int AS signups,
        COUNT(*) FILTER (WHERE event_type = 'api_key_created')::int AS "apiKeys"
      FROM dkp_funnel_events
      ${fnSince}
      GROUP BY channel
      ORDER BY (
        COUNT(*) FILTER (WHERE event_type = 'page_view' AND visitor_kind = 'human')
        + COUNT(*) FILTER (WHERE event_type = 'shortlink_click')
      ) DESC, channel ASC
      LIMIT 20;
    `)

    topPathsHuman = await safeQuery('dkp_funnel_events.paths.human', sql`
      SELECT path, COUNT(*)::int AS hits
      FROM dkp_funnel_events
      WHERE event_type = 'page_view' AND visitor_kind = 'human' AND path IS NOT NULL AND path <> ''
        ${sinceExpr ? sql`AND created_at >= ${sinceExpr}` : sql``}
      GROUP BY path
      ORDER BY hits DESC
      LIMIT 10;
    `)

    topPathsCrawler = await safeQuery('dkp_funnel_events.paths.crawler', sql`
      SELECT path, COUNT(*)::int AS hits
      FROM dkp_funnel_events
      WHERE event_type = 'page_view' AND visitor_kind = 'crawler' AND path IS NOT NULL AND path <> ''
        ${sinceExpr ? sql`AND created_at >= ${sinceExpr}` : sql``}
      GROUP BY path
      ORDER BY hits DESC
      LIMIT 10;
    `)
  }

  const notes: string[] = []
  if (!hasFunnelEvents) {
    notes.push('Tabella dkp_funnel_events non ancora popolata: visite umani vs crawler e top path restano null finche non arriva il primo evento reale.')
  } else {
    notes.push('Il tracciamento in dkp_funnel_events parte dal deploy di funnel-tracker.ts: i periodi precedenti non vengono stimati o riempiti retroattivamente.')
    notes.push('Eventi diretti signup, api_key_created e api_first_call collegati dal deploy: per lo storico precedente fanno fede users, api_keys e api_logs.')
  }
  notes.push('I clic in channelsCumulative provengono da dkp_short_links.clicks_count e sono cumulativi (non filtrati per range).')

  return {
    success: true,
    generatedAt: new Date().toISOString(),
    range,
    dbLatencyMs: Date.now() - t0,
    dataAvailability: {
      registrations: hasTable('users'),
      apiKeys: hasTable('api_keys') || hasTable('dkp_api_keys'),
      apiCalls: hasTable('api_logs'),
      communityAndXp: hasTable('node_posts') || hasTable('xp_transactions'),
      revenue: hasTable('orders'),
      shortlinkClicksCumulative: hasTable('dkp_short_links'),
      humanVsCrawlerVisits: hasFunnelEvents,
      channelAttributionFunnel: hasFunnelEvents
    },
    funnel: {
      visitsHuman: trafficSummary ? trafficSummary.visitsHuman : null,
      visitsCrawler: trafficSummary ? trafficSummary.visitsCrawler : null,
      visitsUnknown: trafficSummary ? trafficSummary.visitsUnknown : null,
      shortlinkClicksInRange: trafficSummary ? trafficSummary.shortlinkClicksInRange : null,
      signupsTracked: trafficSummary ? trafficSummary.signupsTracked : null,
      apiKeysTracked: trafficSummary ? trafficSummary.apiKeysTracked : null,
      apiFirstCallsTracked: trafficSummary ? trafficSummary.apiFirstCallsTracked : null,
      trafficByChannel,
      topPathsHuman,
      topPathsCrawler,
      registrations: usersSummary,
      registrationsDaily14d: usersDaily,
      apiKeys: {
        developerKeys: apiKeysStats,
        developerKeysByTier: apiKeysByTier,
        gatewayKeys: gatewayKeysStats
      },
      apiCalls: apiCallsSummary,
      apiTopEndpoints,
      community: {
        blogPostsPublished: blogCount,
        nodePosts: nodePostsCount,
        nodeComments: nodeCommentsCount,
        newsStories: storiesCount,
        vaultEntries: vaultCount,
        bounties: bountiesCount,
        adsCampaigns: adsCount,
        xp: xpSummary
      },
      revenue: {
        paidByCurrency: revenueByCurrency,
        ordersByStatus: ordersStatusBreakdown
      }
    },
    channelsCumulative: channels,
    notes,
    warnings
  }
})
