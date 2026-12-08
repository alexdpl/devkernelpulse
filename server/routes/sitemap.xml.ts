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
  const nowIso = new Date().toISOString()

  const entries: SitemapEntry[] = [
    { loc: `${baseUrl}/`, lastmod: nowIso, changefreq: 'hourly', priority: '1.0' },
    { loc: `${baseUrl}/news`, lastmod: nowIso, changefreq: 'hourly', priority: '0.9' },
    { loc: `${baseUrl}/newest`, lastmod: nowIso, changefreq: 'hourly', priority: '0.8' },
    { loc: `${baseUrl}/ask`, lastmod: nowIso, changefreq: 'hourly', priority: '0.8' },
    { loc: `${baseUrl}/show`, lastmod: nowIso, changefreq: 'hourly', priority: '0.8' },
    { loc: `${baseUrl}/jobs`, lastmod: nowIso, changefreq: 'daily', priority: '0.8' },
    { loc: `${baseUrl}/blog`, lastmod: nowIso, changefreq: 'daily', priority: '0.9' },
    { loc: `${baseUrl}/nodes`, lastmod: nowIso, changefreq: 'daily', priority: '0.9' },
    { loc: `${baseUrl}/docs`, changefreq: 'weekly', priority: '0.8' },
    { loc: `${baseUrl}/docs/faq`, changefreq: 'weekly', priority: '0.7' },
    { loc: `${baseUrl}/docs/ecosystem`, changefreq: 'weekly', priority: '0.7' },
    { loc: `${baseUrl}/tools`, changefreq: 'weekly', priority: '0.8' },
    { loc: `${baseUrl}/shop`, changefreq: 'weekly', priority: '0.7' },
    { loc: `${baseUrl}/features`, changefreq: 'weekly', priority: '0.7' },
    { loc: `${baseUrl}/roadmap`, changefreq: 'weekly', priority: '0.7' },
    { loc: `${baseUrl}/about`, changefreq: 'monthly', priority: '0.6' },
    { loc: `${baseUrl}/status`, changefreq: 'daily', priority: '0.5' },
    { loc: `${baseUrl}/contact`, changefreq: 'monthly', priority: '0.5' }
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
        const blogRes = await db.execute(sql`SELECT * FROM dkp_blog_posts ORDER BY id DESC LIMIT 1000`)
        const blogRows = Array.isArray(blogRes) ? blogRes : (blogRes as any)?.rows ?? []
        for (const row of blogRows) {
          if (!row?.slug) continue
          if (row.status && String(row.status).toLowerCase() !== 'published') continue
          if (row.published !== undefined && !row.published) continue

          entries.push({
            loc: `${baseUrl}/blog/${encodeURIComponent(String(row.slug))}`,
            lastmod: formatIsoDate(row.updated_at || row.published_at || row.created_at),
            changefreq: 'weekly',
            priority: '0.85'
          })
        }
      } catch {}

      try {
        const storiesRes = await db.execute(sql`
          SELECT id, created_at
          FROM hn_stories
          ORDER BY id DESC
          LIMIT 2000
        `)
        const storyRows = Array.isArray(storiesRes) ? storiesRes : (storiesRes as any)?.rows ?? []
        for (const row of storyRows) {
          if (!row?.id) continue
          entries.push({
            loc: `${baseUrl}/item/${encodeURIComponent(String(row.id))}`,
            lastmod: formatIsoDate(row.created_at),
            changefreq: 'daily',
            priority: '0.65'
          })
        }
      } catch {}
    }
  } catch {}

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
  setResponseHeader(event, 'X-DKP-Version', 'v2.7.0-PURE-SQL-NEXT')
  return xml
})