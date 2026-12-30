// server/api/translator/alternates.get.ts
import { defineEventHandler, getQuery } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '../../utils/db'
import { normalizeLocale, DKP_PRIMARY_LOCALE } from '../../utils/contentTranslations'

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const rawType = String(query.type || '').trim()
  const entityType = rawType === 'node_thread' ? 'node_thread' : (rawType === 'blog_post' ? 'blog_post' : '')
  if (!entityType) {
    return { ok: true, locales: [] as string[] }
  }

  const db = await getDb()
  if (!db) {
    return { ok: true, locales: [] as string[] }
  }

  try {
    let rows: any[] = []
    if (entityType === 'blog_post') {
      const slug = String(query.slug || '').trim()
      if (!slug) return { ok: true, locales: [] as string[] }
      rows = extractRows(await db.execute(sql`
        SELECT DISTINCT locale
        FROM content_translations
        WHERE entity_type = 'blog_post'
          AND slug = ${slug}
          AND quality_status = 'verified'
        ORDER BY locale ASC
      `).catch(() => []))
    } else {
      const rawId = String(query.id || '').trim()
      const m = rawId.match(/^(\d+)/)
      const entityId = m ? m[1]! : rawId
      if (!entityId) return { ok: true, locales: [] as string[] }
      rows = extractRows(await db.execute(sql`
        SELECT DISTINCT locale
        FROM content_translations
        WHERE entity_type = 'node_thread'
          AND entity_id = ${entityId}
          AND quality_status = 'verified'
        ORDER BY locale ASC
      `).catch(() => []))
    }

    const locales = rows
      .map((r) => normalizeLocale(r?.locale))
      .filter((l): l is NonNullable<typeof l> => Boolean(l && l !== DKP_PRIMARY_LOCALE))

    return { ok: true, locales }
  } catch {
    return { ok: true, locales: [] as string[] }
  }
})