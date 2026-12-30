// server/api/admin/translator/status.get.ts
import { defineEventHandler, createError } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '../../../utils/db'

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

export default defineEventHandler(async () => {
  const db = await getDb()
  if (!db) {
    throw createError({ statusCode: 503, statusMessage: 'Database non disponibile' })
  }

  const [totalsRows, blogTotalRows, threadTotalRows, cacheRows] = await Promise.all([
    db.execute(sql`
      SELECT entity_type AS "entityType", locale, quality_status AS "qualityStatus", COUNT(*)::int AS count
      FROM content_translations
      GROUP BY entity_type, locale, quality_status
      ORDER BY entity_type ASC, locale ASC, quality_status ASC
    `).then(extractRows).catch(() => []),
    db.execute(sql`
      SELECT COUNT(*)::int AS total
      FROM blog_posts
      WHERE slug IS NOT NULL AND slug <> ''
        AND UPPER(COALESCE(status, 'PUBLISHED')) = 'PUBLISHED'
    `).then(extractRows).catch(() => []),
    db.execute(sql`
      SELECT COUNT(*)::int AS total
      FROM node_posts np
      LEFT JOIN nodes n ON n.id = np.node_id
      WHERE np.title IS NOT NULL AND np.title <> ''
        AND COALESCE(n.is_private, false) = false
    `).then(extractRows).catch(() => []),
    db.execute(sql`
      SELECT provider, COUNT(*)::int AS count
      FROM dkp_translation_cache
      GROUP BY provider
      ORDER BY count DESC
    `).then(extractRows).catch(() => [])
  ])

  return {
    ok: true,
    sources: {
      publishedBlogPosts: Number(blogTotalRows[0]?.total || 0),
      publicNodeThreads: Number(threadTotalRows[0]?.total || 0)
    },
    contentTranslations: totalsRows,
    inlineCacheByProvider: cacheRows
  }
})