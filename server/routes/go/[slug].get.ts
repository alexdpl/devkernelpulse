// server/routes/go/[slug].get.ts
import { defineEventHandler, getRouterParam, getQuery, sendRedirect, createError, setResponseHeader } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { recordFunnelEventFromEvent } from '~~/server/utils/dkpFunnel'

const BUILTIN_SHORT_LINKS: Record<string, { url: string; isAffiliate?: boolean }> = {
  ig: {
    url: 'https://devkernelpulse.org/?utm_source=instagram&utm_medium=social&utm_campaign=launch_api'
  },
  fb: {
    url: 'https://devkernelpulse.org/?utm_source=facebook&utm_medium=social&utm_campaign=launch_api'
  },
  li: {
    url: 'https://devkernelpulse.org/?utm_source=linkedin&utm_medium=social&utm_campaign=launch_api'
  },
  x: {
    url: 'https://devkernelpulse.org/?utm_source=x&utm_medium=social&utm_campaign=launch_api'
  },
  th: {
    url: 'https://devkernelpulse.org/?utm_source=threads&utm_medium=social&utm_campaign=launch_api'
  },
  free: {
    url: 'https://devkernelpulse.org/login?mode=register&plan=free&redirect=/user/dashboard?tab=api'
  },
  shield: {
    url: 'https://devkernelpulse.org/tools/sentinel-scan?utm_source=social&utm_medium=organic&utm_campaign=sentinel_shield'
  },
  shop: {
    url: 'https://devkernelpulse.org/shop?utm_source=social&utm_medium=organic&utm_campaign=dkp_shop'
  },
  graphrag: {
    url: 'https://devkernelpulse.org/tools/sentinel-graphrag?utm_campaign=sentinel_graphrag'
  }
}

const SOURCE_UTM_MAP: Record<string, string> = {
  fb: 'facebook',
  ig: 'instagram',
  li: 'linkedin',
  x: 'x',
  th: 'threads'
}

let shortLinkSchemaReady = false

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

function resolveSourceParam(raw: unknown): string | null {
  const val = typeof raw === 'string' ? raw.trim().toLowerCase() : ''
  if (!val) return null
  return Object.prototype.hasOwnProperty.call(SOURCE_UTM_MAP, val)
    ? SOURCE_UTM_MAP[val]!
    : null
}

function applySourceUtm(rawTarget: string, utmSource: string | null): string {
  if (!utmSource) return rawTarget
  try {
    const isRelative = rawTarget.startsWith('/') && !rawTarget.startsWith('//')
    const url = isRelative
      ? new URL(rawTarget, 'https://devkernelpulse.org')
      : new URL(rawTarget)

    if (url.protocol !== 'https:' && url.protocol !== 'http:') {
      return rawTarget
    }

    url.searchParams.set('utm_source', utmSource)
    if (!url.searchParams.has('utm_medium')) {
      url.searchParams.set('utm_medium', 'social')
    }

    return isRelative
      ? `${url.pathname}${url.search}${url.hash}`
      : url.toString()
  } catch {
    return rawTarget
  }
}

async function ensureShortLinkSchema(db: any): Promise<boolean> {
  if (shortLinkSchemaReady) return true
  try {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS dkp_short_links (
        id SERIAL PRIMARY KEY,
        slug VARCHAR(80) UNIQUE NOT NULL,
        target_url TEXT NOT NULL,
        category VARCHAR(32) NOT NULL DEFAULT 'social',
        label VARCHAR(160),
        is_affiliate BOOLEAN NOT NULL DEFAULT FALSE,
        clicks_count INT NOT NULL DEFAULT 0,
        source_clicks JSONB NOT NULL DEFAULT '{}'::jsonb,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `)
    await db.execute(sql`
      ALTER TABLE dkp_short_links
      ADD COLUMN IF NOT EXISTS source_clicks JSONB NOT NULL DEFAULT '{}'::jsonb;
    `)
    shortLinkSchemaReady = true
    return true
  } catch (err: any) {
    console.warn('[DKP SHORTLINK SCHEMA WARN]:', err?.message)
    return false
  }
}

export default defineEventHandler(async (event) => {
  const rawSlug = String(getRouterParam(event, 'slug') || '').trim().toLowerCase()

  if (!rawSlug || !/^[a-z0-9-_]{1,80}$/.test(rawSlug)) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Slug short-link non valido.'
    })
  }

  const query = getQuery(event)
  const resolvedSource = resolveSourceParam(query.s)
  const clickChannel = resolvedSource ?? 'direct'

  setResponseHeader(event, 'X-Robots-Tag', 'noindex, nofollow')
  setResponseHeader(event, 'Cache-Control', 'no-store, no-cache, must-revalidate')
  setResponseHeader(event, 'Referrer-Policy', 'no-referrer-when-downgrade')

  // 1. Link dinamici salvati su Neon PostgreSQL
  try {
    const db = await getDb()
    if (db) {
      const hasSourceColumn = await ensureShortLinkSchema(db)

      const res = hasSourceColumn
        ? await db.execute(sql`
            UPDATE dkp_short_links
            SET clicks_count = COALESCE(clicks_count, 0) + 1,
                source_clicks = jsonb_set(
                  COALESCE(source_clicks, '{}'::jsonb),
                  ARRAY[${clickChannel}]::text[],
                  to_jsonb(COALESCE((source_clicks ->> ${clickChannel})::int, 0) + 1),
                  true
                ),
                updated_at = NOW()
            WHERE slug = ${rawSlug}
              AND is_active = TRUE
            RETURNING target_url;
          `)
        : await db.execute(sql`
            UPDATE dkp_short_links
            SET clicks_count = COALESCE(clicks_count, 0) + 1,
                updated_at = NOW()
            WHERE slug = ${rawSlug}
              AND is_active = TRUE
            RETURNING target_url;
          `)

      const row = extractRows(res)[0]
      if (row?.target_url) {
        recordFunnelEventFromEvent(event, { eventType: 'shortlink_click', path: `/go/${rawSlug}`, refId: rawSlug, channelOverride: clickChannel })
        const finalUrl = applySourceUtm(String(row.target_url), resolvedSource)
        return sendRedirect(event, finalUrl, 302)
      }
    }
  } catch (err: any) {
    console.warn('[DKP SHORTLINK DB WARN]:', err?.message)
  }

  // 2. Fallback sugli shortcut nativi social / funnel
  const builtin = BUILTIN_SHORT_LINKS[rawSlug]
  if (builtin?.url) {
    const finalUrl = applySourceUtm(builtin.url, resolvedSource)
    return sendRedirect(event, finalUrl, 302)
  }

  throw createError({
    statusCode: 404,
    statusMessage: 'Short-link non trovato o disattivato.'
  })
})