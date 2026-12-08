import { defineEventHandler, readBody, setResponseHeader } from 'h3'
import { sql } from 'drizzle-orm'
import { queryRows } from '~~/server/utils/pureSql'
import { submitUrlsToIndexNow } from '~~/server/utils/indexnow'

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'X-DKP-Version', 'v2.7.0-PURE-SQL-NEXT')

  const body = await readBody<{ urls?: string[]; syncRecent?: boolean }>(event).catch(() => ({}))
  const urlsToSubmit: string[] = Array.isArray(body?.urls) ? [...body.urls] : []

  if (body?.syncRecent || urlsToSubmit.length === 0) {
    urlsToSubmit.push('/', '/news', '/blog', '/nodes')

    try {
      const nodes = await queryRows<{ slug?: string }>(sql`SELECT slug FROM nodes LIMIT 200`)
      for (const n of nodes) {
        if (n.slug) urlsToSubmit.push(`/nodes/${encodeURIComponent(n.slug)}`)
      }
    } catch {}

    try {
      const posts = await queryRows<{ slug?: string }>(
        sql`SELECT slug FROM dkp_blog_posts ORDER BY id DESC LIMIT 100`
      )
      for (const p of posts) {
        if (p.slug) urlsToSubmit.push(`/blog/${encodeURIComponent(p.slug)}`)
      }
    } catch {}

    try {
      const stories = await queryRows<{ id?: number | string }>(
        sql`SELECT id FROM hn_stories ORDER BY id DESC LIMIT 200`
      )
      for (const s of stories) {
        if (s.id) urlsToSubmit.push(`/item/${encodeURIComponent(String(s.id))}`)
      }
    } catch {}
  }

  const result = await submitUrlsToIndexNow(urlsToSubmit)
  return {
    ...result,
    version: 'v2.7.0-PURE-SQL-NEXT'
  }
})