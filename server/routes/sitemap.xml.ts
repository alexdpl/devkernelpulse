import { defineEventHandler, setResponseHeader } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { getVerifiedSitemapTranslationsMap } from '~~/server/utils/contentTranslations'

interface SitemapAlternate {
  hreflang: string
  href: string
}

interface SitemapEntry {
  loc: string
  lastmod?: string
  changefreq: 'always' | 'hourly' | 'daily' | 'weekly' | 'monthly'
  priority: string
  alternates?: SitemapAlternate[]
}

function escapeXml(unsafe: string): string {
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function formatIsoDate(val: unknown): string | undefined {
  if (!val) return undefined
  const d = new Date(String(val))
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString()
}

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event)
  const baseUrl = (config.public?.siteUrl || 'https://devkernelpulse.org').replace(/\/+$/, '')

  const entries: SitemapEntry[] = [
    { loc: `${baseUrl}/`, changefreq: 'hourly', priority: '1.0' },
    { loc: `${baseUrl}/blog`, changefreq: 'daily', priority: '0.9' },
    { loc: `${baseUrl}/nodes`, changefreq: 'daily', priority: '0.9' },
    { loc: `${baseUrl}/docs`, changefreq: 'weekly', priority: '0.8' },
    { loc: `${baseUrl}/docs/faq`, changefreq: 'weekly', priority: '0.7' },
    { loc: `${baseUrl}/docs/ecosystem`, changefreq: 'weekly', priority: '0.7' },
    { loc: `${baseUrl}/tools`, changefreq: 'weekly', priority: '0.8' },
    { loc: `${baseUrl}/shop`, changefreq: 'weekly', priority: '0.7' },
    { loc: `${baseUrl}/features`, changefreq: 'weekly', priority: '0.7' },
    { loc: `${baseUrl}/roadmap`, changefreq: 'weekly', priority: '0.7' },
    { loc: `${baseUrl}/about`, changefreq: 'monthly', priority: '0.6' },
    { loc: `${baseUrl}/status`, changefreq: 'daily', priority: '0.5' },
    { loc: `${baseUrl}/contact`, changefreq: 'monthly', priority: '0.5' },
    { loc: `${baseUrl}/jobs`, changefreq: 'daily', priority: '0.7' },
    { loc: `${baseUrl}/bounties`, changefreq: 'daily', priority: '0.7' },
    { loc: `${baseUrl}/quests`, changefreq: 'weekly', priority: '0.6' },
    { loc: `${baseUrl}/vault`, changefreq: 'daily', priority: '0.8' },
    { loc: `${baseUrl}/docs/api`, changefreq: 'weekly', priority: '0.8' },
    { loc: `${baseUrl}/docs/sdk`, changefreq: 'weekly', priority: '0.8' },
    { loc: `${baseUrl}/docs/cli-automation`, changefreq: 'weekly', priority: '0.7' },
    { loc: `${baseUrl}/docs/gamification`, changefreq: 'weekly', priority: '0.6' },
    { loc: `${baseUrl}/docs/BEMYAGENT.md`, changefreq: 'weekly', priority: '0.8' },
    { loc: `${baseUrl}/tools/sentinel-scan`, changefreq: 'weekly', priority: '0.9' },
    { loc: `${baseUrl}/tools/sentinel-graphrag`, changefreq: 'weekly', priority: '0.9' },
    { loc: `${baseUrl}/tools/nexus-api-explorer`, changefreq: 'weekly', priority: '0.8' },
    { loc: `${baseUrl}/tools/openui-studio`, changefreq: 'weekly', priority: '0.8' },
    { loc: `${baseUrl}/tools/proof-of-code`, changefreq: 'weekly', priority: '0.8' },
    { loc: `${baseUrl}/tools/ai-repo-scanner`, changefreq: 'weekly', priority: '0.7' },
    { loc: `${baseUrl}/tools/ai-scanner`, changefreq: 'weekly', priority: '0.7' },
    { loc: `${baseUrl}/tools/cli-toolkit`, changefreq: 'weekly', priority: '0.7' },
    { loc: `${baseUrl}/tools/terminal`, changefreq: 'weekly', priority: '0.6' },
    { loc: `${baseUrl}/guidelines`, changefreq: 'monthly', priority: '0.5' },
    { loc: `${baseUrl}/legal`, changefreq: 'monthly', priority: '0.4' },
    { loc: `${baseUrl}/legal/privacy`, changefreq: 'monthly', priority: '0.4' },
    { loc: `${baseUrl}/legal/terms`, changefreq: 'monthly', priority: '0.4' },
    { loc: `${baseUrl}/legal/cookie-policy`, changefreq: 'monthly', priority: '0.4' }
  ]

  try {
    const db = await getDb()
    if (db) {
      const [blogAltMap, threadAltMap] = await Promise.all([
        getVerifiedSitemapTranslationsMap(db, 'blog_post'),
        getVerifiedSitemapTranslationsMap(db, 'node_thread')
      ])

      try {
        const nodesRes = await db.execute(sql`SELECT * FROM nodes ORDER BY id ASC LIMIT 500`)
        const nodeRows = Array.isArray(nodesRes) ? nodesRes : (nodesRes as any)?.rows ?? []
        for (const row of nodeRows) {
          if (!row?.slug) continue
          if (row.is_private === true || row.is_private === 1 || row.is_private === 'true') continue
          const cleanNodeSlug = String(row.slug).toLowerCase().replace(/^(n\/)+/i, '').trim()
          if (!cleanNodeSlug) continue
          entries.push({
            loc: `${baseUrl}/nodes/n/${encodeURIComponent(cleanNodeSlug)}`,
            lastmod: formatIsoDate(row.updated_at || row.created_at),
            changefreq: 'daily',
            priority: '0.8'
          })
        }
      } catch {}

      try {
        const blogRes = await db.execute(sql`SELECT * FROM blog_posts WHERE slug IS NOT NULL AND slug <> '' AND UPPER(COALESCE(status, 'PUBLISHED')) = 'PUBLISHED' ORDER BY COALESCE(updated_at, created_at) DESC LIMIT 1000`)
        const blogRows = Array.isArray(blogRes) ? blogRes : (blogRes as any)?.rows ?? []
        for (const row of blogRows) {
          if (!row?.slug) continue
          const st = String(row.status || '').trim().toLowerCase()
          if (st === 'draft' || st === 'archived' || st === 'deleted') continue
          if (row.published === false || row.published === 0 || row.published === 'false') continue

          const rawSlug = String(row.slug).trim()
          const encodedSlug = encodeURIComponent(rawSlug)
          const itLoc = `${baseUrl}/blog/${encodedSlug}`
          const itLastmod = formatIsoDate(row.updated_at || row.published_at || row.created_at)
          const alts = blogAltMap.get(rawSlug) || []

          const alternates: SitemapAlternate[] | undefined = alts.length > 0
            ? [
                { hreflang: 'x-default', href: itLoc },
                { hreflang: 'it', href: itLoc },
                ...alts.map((a) => ({
                  hreflang: a.htmlLang,
                  href: `${baseUrl}${a.prefix}/blog/${encodedSlug}`
                }))
              ]
            : undefined

          entries.push({
            loc: itLoc,
            lastmod: itLastmod,
            changefreq: 'weekly',
            priority: '0.85',
            alternates
          })

          if (alternates) {
            for (const a of alts) {
              entries.push({
                loc: `${baseUrl}${a.prefix}/blog/${encodedSlug}`,
                lastmod: formatIsoDate(a.updatedAt) || itLastmod,
                changefreq: 'weekly',
                priority: '0.8',
                alternates
              })
            }
          }
        }
      } catch (err) { console.warn('[sitemap] blog_posts error:', err) }

      // Thread forum: aggiunti solo se hanno traduzioni verified in content_translations
      if (threadAltMap.size > 0) {
        try {
          const threadIds = Array.from(threadAltMap.keys()).filter((id) => /^\d+$/.test(id)).map(Number)
          if (threadIds.length > 0) {
            const threadRes = await db.execute(sql`
              SELECT np.id, COALESCE(np.updated_at, np.created_at) AS updated_at
              FROM node_posts np
              LEFT JOIN nodes n ON n.id = np.node_id
              WHERE COALESCE(n.is_private, false) = false
              ORDER BY COALESCE(np.updated_at, np.created_at) DESC
              LIMIT 2000
            `)
            const threadRows = Array.isArray(threadRes) ? threadRes : (threadRes as any)?.rows ?? []
            const allowedSet = new Set(threadIds.map(String))
            for (const row of threadRows) {
              const idStr = String(row?.id || '')
              if (!allowedSet.has(idStr)) continue
              const alts = threadAltMap.get(idStr) || []
              if (alts.length === 0) continue
              const itLoc = `${baseUrl}/nodes/thread/${encodeURIComponent(idStr)}`
              const itLastmod = formatIsoDate(row.updated_at)
              const alternates: SitemapAlternate[] = [
                { hreflang: 'x-default', href: itLoc },
                { hreflang: 'it', href: itLoc },
                ...alts.map((a) => ({
                  hreflang: a.htmlLang,
                  href: `${baseUrl}${a.prefix}/nodes/thread/${encodeURIComponent(idStr)}`
                }))
              ]
              entries.push({ loc: itLoc, lastmod: itLastmod, changefreq: 'weekly', priority: '0.75', alternates })
              for (const a of alts) {
                entries.push({
                  loc: `${baseUrl}${a.prefix}/nodes/thread/${encodeURIComponent(idStr)}`,
                  lastmod: formatIsoDate(a.updatedAt) || itLastmod,
                  changefreq: 'weekly',
                  priority: '0.7',
                  alternates
                })
              }
            }
          }
        } catch (err) { console.warn('[sitemap] node_posts hreflang error:', err) }
      }
    }
  } catch (err) { console.warn('[sitemap] db error:', err) }

  const urlNodes = entries
    .map((entry) => {
      const lastmodTag = entry.lastmod ? `\n    <lastmod>${escapeXml(entry.lastmod)}</lastmod>` : ''
      const altTags = entry.alternates && entry.alternates.length > 0
        ? '\n' + entry.alternates
            .map((a) => `    <xhtml:link rel="alternate" hreflang="${escapeXml(a.hreflang)}" href="${escapeXml(a.href)}" />`)
            .join('\n')
        : ''
      return `  <url>\n    <loc>${escapeXml(entry.loc)}</loc>${lastmodTag}${altTags}\n    <changefreq>${entry.changefreq}</changefreq>\n    <priority>${entry.priority}</priority>\n  </url>`
    })
    .join('\n')

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urlNodes}
</urlset>`

  setResponseHeader(event, 'Content-Type', 'application/xml; charset=utf-8')
  setResponseHeader(event, 'X-DKP-Version', 'v2.8.0-PURE-SQL-NEXT')
  return xml
})