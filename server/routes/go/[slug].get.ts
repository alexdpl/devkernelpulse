// server/routes/go/[slug].get.ts
import { defineEventHandler, getRouterParam, sendRedirect, createError, setResponseHeader } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'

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
  free: {
    url: 'https://devkernelpulse.org/login?mode=register&plan=free&redirect=/user/dashboard?tab=api'
  },
  shield: {
    url: 'https://devkernelpulse.org/tools/sentinel-scan?utm_source=social&utm_medium=organic&utm_campaign=sentinel_shield'
  },
  shop: {
    url: 'https://devkernelpulse.org/shop?utm_source=social&utm_medium=organic&utm_campaign=dkp_shop'
  }
}

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

export default defineEventHandler(async (event) => {
  const rawSlug = String(getRouterParam(event, 'slug') || '').trim().toLowerCase()

  if (!rawSlug || !/^[a-z0-9-_]{1,80}$/.test(rawSlug)) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Slug short-link non valido.'
    })
  }

  setResponseHeader(event, 'X-Robots-Tag', 'noindex, nofollow')
  setResponseHeader(event, 'Cache-Control', 'no-store, no-cache, must-revalidate')
  setResponseHeader(event, 'Referrer-Policy', 'no-referrer-when-downgrade')

  // 1. Cerca prima nei link dinamici salvati su Neon PostgreSQL (es. link affiliati Amazon)
  try {
    const db = await getDb()
    if (db) {
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS dkp_short_links (
          id SERIAL PRIMARY KEY,
          slug VARCHAR(80) UNIQUE NOT NULL,
          target_url TEXT NOT NULL,
          category VARCHAR(32) NOT NULL DEFAULT 'social',
          label VARCHAR(160),
          is_affiliate BOOLEAN NOT NULL DEFAULT FALSE,
          clicks_count INT NOT NULL DEFAULT 0,
          is_active BOOLEAN NOT NULL DEFAULT TRUE,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `).catch(() => null)

      const res = await db.execute(sql`
        UPDATE dkp_short_links
        SET clicks_count = COALESCE(clicks_count, 0) + 1,
            updated_at = NOW()
        WHERE slug = ${rawSlug}
          AND is_active = TRUE
        RETURNING target_url;
      `)

      const row = extractRows(res)[0]
      if (row?.target_url) {
        return sendRedirect(event, String(row.target_url), 302)
      }
    }
  } catch (err: any) {
    console.warn('[DKP SHORTLINK DB WARN]:', err?.message)
  }

  // 2. Fallback sugli shortcut nativi social / funnel
  const builtin = BUILTIN_SHORT_LINKS[rawSlug]
  if (builtin?.url) {
    return sendRedirect(event, builtin.url, 302)
  }

  throw createError({
    statusCode: 404,
    statusMessage: 'Short-link non trovato o disattivato.'
  })
})