import { defineEventHandler, setResponseHeader } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'

interface SitemapEntry {
  loc: string
  lastmod?: string
  changefreq: 'always' | 'hourly' | 'daily' | 'weekly' | 'monthly'
  priority: string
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
    { loc: `${baseUrl}/news`, changefreq: 'hourly', priority: '0.8' },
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
    { loc: `${baseUrl}/feed`, changefreq: 'hourly', priority: '0.8' },
    { loc: `${baseUrl}/newest`, changefreq: 'hourly', priority: '0.8' },
    { loc: `${baseUrl}/ask`, changefreq: 'daily', priority: '0.7' },
    { loc: `${baseUrl}/show`, changefreq: 'daily', priority: '0.7' },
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
      try {
        const nodesRes = await db.execute(sql`SELECT * FROM nodes ORDER BY id ASC LIMIT 500`)
        const nodeRows = Array.isArray(nodesRes) ? nodesRes : (nodesRes as any)?.rows ?? []
        for (const row of nodeRows) {
          if (!row?.slug) continue
          entries.push({
            loc: `${baseUrl}/nodes/${encodeURIComponent(String(row.slug))}`,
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

          entries.push({
            loc: `${baseUrl}/blog/${encodeURIComponent(String(row.slug))}`,
            lastmod: formatIsoDate(row.updated_at || row.published_at || row.created_at),
            changefreq: 'weekly',
            priority: '0.85'
          })
        }
      } catch (err) { console.warn('[sitemap] blog_posts error:', err) }
    }
  } catch (err) { console.warn('[sitemap] db error:', err) }

  const urlNodes = entries
    .map((entry) => {
      const lastmodTag = entry.lastmod ? `\n    <lastmod>${escapeXml(entry.lastmod)}</lastmod>` : ''
      return `  <url>\n    <loc>${escapeXml(entry.loc)}</loc>${lastmodTag}\n    <changefreq>${entry.changefreq}</changefreq>\n    <priority>${entry.priority}</priority>\n  </url>`
    })
    .join('\n')

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urlNodes}
</urlset>`

  setResponseHeader(event, 'Content-Type', 'application/xml; charset=utf-8')
  setResponseHeader(event, 'X-DKP-Version', 'v2.8.0-PURE-SQL-NEXT')
  return xml
})
