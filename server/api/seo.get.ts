import { defineEventHandler, setResponseHeader } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'X-DKP-Version', 'v2.7.0-PURE-SQL-NEXT')
  setResponseHeader(event, 'Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600')

  const fallback = {
    siteTitle: 'DevKernelPulse — The Next-Gen Developer & AI Ecosystem',
    metaDescription: 'Piattaforma SaaS avanzata per Nuxt 4 con Neural Playground, OpenUI Studio, Proof-of-Code Vault e API Gateway protetto.',
    ogImage: 'https://devkernelpulse.org/og-cover.png',
    robotsPolicy: 'index, follow',
    canonicalBase: 'https://devkernelpulse.org'
  }

  try {
    const db = await getDb()
    if (!db) return { ok: true, seo: fallback }

    const res = await db.execute(sql`
      SELECT site_title, meta_description, og_image, robots_policy, canonical_base
      FROM dkp_seo_settings
      WHERE id = 1
      LIMIT 1
    `)
    const rows = Array.isArray(res) ? res : (res as any)?.rows ?? []
    const row = rows[0]

    if (!row) return { ok: true, seo: fallback }

    return {
      ok: true,
      seo: {
        siteTitle: row.site_title || fallback.siteTitle,
        metaDescription: row.meta_description || fallback.metaDescription,
        ogImage: row.og_image || fallback.ogImage,
        robotsPolicy: row.robots_policy || fallback.robotsPolicy,
        canonicalBase: row.canonical_base || fallback.canonicalBase
      }
    }
  } catch {
    return { ok: true, seo: fallback }
  }
})