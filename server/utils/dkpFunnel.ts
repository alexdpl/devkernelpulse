// server/utils/dkpFunnel.ts
import { sql } from 'drizzle-orm'
import { getQuery, getRequestHeader, type H3Event } from 'h3'
import { getDb } from '~~/server/utils/db'

export type FunnelVisitorKind = 'human' | 'crawler' | 'unknown'
export type FunnelEventType =
  | 'page_view'
  | 'shortlink_click'
  | 'signup'
  | 'api_key_created'
  | 'api_first_call'
  | 'order_paid'

const SAFE_CHANNEL_RE = /^[a-z0-9_-]{1,32}$/

const CRAWLER_UA_RE =
  /(bot|crawler|spider|slurp|mediapartners|facebookexternalhit|twitterbot|linkedinbot|slackbot|discordbot|telegrambot|whatsapp|pinterest|embedly|quora|gptbot|oai-searchbot|chatgpt-user|claudebot|anthropic-ai|perplexitybot|bytespider|ccbot|google-extended|applebot|duckduckbot|bingbot|googlebot|yandex|baiduspider|ahrefsbot|semrushbot|mj12bot|dotbot|petalbot|uptime|pingdom|statuscake|lighthouse|headlesschrome|phantomjs|puppeteer|playwright|curl\/|wget\/|python-requests|python-urllib|httpx|aiohttp|go-http-client|java\/|okhttp|axios\/|node-fetch|undici)/i

const SHORT_CHANNEL_MAP: Record<string, string> = {
  fb: 'facebook',
  facebook: 'facebook',
  ig: 'instagram',
  instagram: 'instagram',
  li: 'linkedin',
  linkedin: 'linkedin',
  x: 'x',
  tw: 'x',
  twitter: 'x',
  th: 'threads',
  threads: 'threads',
  hn: 'hackernews',
  hackernews: 'hackernews',
  gh: 'github',
  github: 'github',
  nl: 'newsletter',
  newsletter: 'newsletter',
  email: 'newsletter',
  google: 'google',
  bing: 'bing',
  ai: 'community',
  grp: 'community',
  group: 'community',
  community: 'community'
}

const SKIP_PATH_PREFIXES = [
  '/_nuxt',
  '/api/',
  '/__',
  '/admin',
  '/go/',
  '/favicon',
  '/.well-known',
  '/.git',
  '/.env',
  '/wp-',
  '/xmlrpc',
  '/cgi-bin',
  '/vendor',
  '/actuator',
  '/phpmyadmin',
  '/server-status'
]

const SKIP_EXT_RE = /\.(js|mjs|cjs|css|png|jpe?g|gif|svg|webp|avif|ico|woff2?|ttf|eot|otf|map|json|xml|txt|pdf|zip|gz|tar|php|asp|aspx|jsp|env|git|sql|bak|yml|yaml|ini|conf)$/i

let funnelSchemaReady = false

export function shouldTrackPagePath(rawPath: string): boolean {
  const path = rawPath.split('?')[0] || '/'
  if (!path.startsWith('/') || path.length > 240) return false
  const lower = path.toLowerCase()
  if (SKIP_PATH_PREFIXES.some((p) => lower.startsWith(p))) return false
  if (SKIP_EXT_RE.test(lower)) return false
  return true
}

export function classifyVisitor(userAgent: string): FunnelVisitorKind {
  const ua = String(userAgent || '').trim()
  if (!ua) return 'unknown'
  if (CRAWLER_UA_RE.test(ua)) return 'crawler'
  if (/mozilla\/5\.0/i.test(ua) && /(chrome|safari|firefox|edg|opera|mobile|android|iphone|ipad)/i.test(ua)) {
    return 'human'
  }
  return 'unknown'
}

export function normalizeChannel(raw: unknown): string | null {
  const val = String(raw || '').trim().toLowerCase()
  if (!val) return null
  if (Object.prototype.hasOwnProperty.call(SHORT_CHANNEL_MAP, val)) {
    return SHORT_CHANNEL_MAP[val]!
  }
  return SAFE_CHANNEL_RE.test(val) ? val : null
}

export function extractFunnelChannel(input: {
  s?: unknown
  utmSource?: unknown
  referrer?: unknown
  channelHint?: unknown
}): string {
  const sChannel = normalizeChannel(input.s)
  if (sChannel) return sChannel

  const utmChannel = normalizeChannel(input.utmSource)
  if (utmChannel) return utmChannel

  const hintChannel = normalizeChannel(input.channelHint)
  const hasExternalHint = Boolean(hintChannel && hintChannel !== 'direct' && hintChannel !== 'internal')

  const ref = String(input.referrer || '').trim()
  if (ref) {
    try {
      const host = new URL(ref).hostname.toLowerCase().replace(/^www\./, '')
      if (host === 'devkernelpulse.org' || host.endsWith('.devkernelpulse.org')) {
        return hasExternalHint ? hintChannel! : 'internal'
      }
      if (host.includes('linkedin.')) return 'linkedin'
      if (host === 't.co' || host === 'x.com' || host.endsWith('.x.com') || host.includes('twitter.')) return 'x'
      if (host.includes('facebook.') || host === 'l.facebook.com' || host === 'lm.facebook.com') return 'facebook'
      if (host.includes('instagram.')) return 'instagram'
      if (host.includes('threads.')) return 'threads'
      if (host === 'news.ycombinator.com') return 'hackernews'
      if (host.includes('github.')) return 'github'
      if (host.includes('google.')) return 'google'
      if (host.includes('bing.')) return 'bing'
      return hasExternalHint ? hintChannel! : 'other'
    } catch {
      return hasExternalHint ? hintChannel! : 'direct'
    }
  }

  return hasExternalHint ? hintChannel! : 'direct'
}

export async function ensureFunnelEventsSchema(db: any): Promise<boolean> {
  if (funnelSchemaReady) return true
  try {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS dkp_funnel_events (
        id BIGSERIAL PRIMARY KEY,
        event_type VARCHAR(32) NOT NULL,
        visitor_kind VARCHAR(16) NOT NULL DEFAULT 'unknown',
        channel VARCHAR(32) NOT NULL DEFAULT 'direct',
        path VARCHAR(240),
        user_id INTEGER,
        ref_id VARCHAR(80),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `)
    await db.execute(sql`
      CREATE INDEX IF NOT EXISTS idx_dkp_funnel_events_created_at
      ON dkp_funnel_events (created_at DESC);
    `)
    await db.execute(sql`
      CREATE INDEX IF NOT EXISTS idx_dkp_funnel_events_type_kind_created
      ON dkp_funnel_events (event_type, visitor_kind, created_at DESC);
    `)
    await db.execute(sql`
      CREATE INDEX IF NOT EXISTS idx_dkp_funnel_events_channel_created
      ON dkp_funnel_events (channel, created_at DESC);
    `)
    funnelSchemaReady = true
    return true
  } catch (err: any) {
    console.warn('[dkpFunnel] Schema init warning:', err?.message || err)
    return false
  }
}

export function recordFunnelEventDirect(params: {
  eventType: FunnelEventType
  visitorKind?: FunnelVisitorKind
  channel?: string
  path?: string | null
  userId?: number | null
  refId?: string | null
}): void {
  const visitorKind: FunnelVisitorKind = params.visitorKind || 'unknown'
  const channel = normalizeChannel(params.channel) || 'direct'
  const cleanPath = params.path ? String(params.path).split('?')[0].slice(0, 240) : null
  const userId = params.userId && Number(params.userId) > 0 ? Number(params.userId) : null
  const refId = params.refId ? String(params.refId).slice(0, 80) : null

  void (async () => {
    try {
      const db = await getDb()
      if (!db) return
      const ready = await ensureFunnelEventsSchema(db)
      if (!ready) return
      await db.execute(sql`
        INSERT INTO dkp_funnel_events (event_type, visitor_kind, channel, path, user_id, ref_id)
        VALUES (${params.eventType}, ${visitorKind}, ${channel}, ${cleanPath}, ${userId}, ${refId});
      `)
    } catch {
      // Telemetria best-effort: non blocca mai le richieste reali
    }
  })()
}

export function recordFunnelEventFromEvent(
  event: H3Event,
  params: {
    eventType: FunnelEventType
    path?: string
    userId?: number | null
    refId?: string | null
    channelOverride?: string | null
    channelHint?: string | null
  }
): void {
  // 100% cookieless: zero Set-Cookie, zero PII, compatibile con Cloudflare edge cache
  const ua = String(getRequestHeader(event, 'user-agent') || '')
  const referrer = String(getRequestHeader(event, 'referer') || '')
  let query: Record<string, any> = {}
  try {
    query = getQuery(event) || {}
  } catch {}

  const rawPath = params.path ?? String(event.path || event.node?.req?.url || '/')
  const cleanPath = (rawPath.split('?')[0] || '/').slice(0, 240)
  const visitorKind = classifyVisitor(ua)
  const channel =
    normalizeChannel(params.channelOverride) ||
    extractFunnelChannel({
      s: query.s,
      utmSource: query.utm_source,
      referrer,
      channelHint: params.channelHint ?? query.ref_ch
    })

  recordFunnelEventDirect({
    eventType: params.eventType,
    visitorKind,
    channel,
    path: cleanPath,
    userId: params.userId,
    refId: params.refId
  })
}
