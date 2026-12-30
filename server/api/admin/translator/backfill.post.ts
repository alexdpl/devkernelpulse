// server/api/admin/translator/backfill.post.ts
import { defineEventHandler, readBody, createError } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '../../../utils/db'
import {
  DKP_PRIMARY_LOCALE,
  DKP_WAVE1_LOCALES,
  normalizeLocale,
  translateAndUpsertEntity,
  type DkpLocale
} from '../../../utils/contentTranslations'

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export default defineEventHandler(async (event) => {
  const body = (await readBody(event).catch(() => ({}))) as Record<string, any>
  const entityType = body?.entityType === 'node_thread' ? 'node_thread' : 'blog_post'
  const rawLocales = Array.isArray(body?.locales) && body.locales.length > 0
    ? body.locales
    : [...DKP_WAVE1_LOCALES]

  const locales = Array.from(
    new Set(
      rawLocales
        .map((l: any) => normalizeLocale(l))
        .filter((l: DkpLocale | null): l is DkpLocale => Boolean(l && l !== DKP_PRIMARY_LOCALE))
    )
  )
  if (locales.length === 0) {
    throw createError({ statusCode: 400, statusMessage: 'Specifica almeno una lingua secondaria valida' })
  }

  const limit = Math.min(25, Math.max(1, Number(body?.limit || 3)))
  const offset = Math.max(0, Number(body?.offset || 0))
  const delayMs = Math.min(5000, Math.max(0, Number(body?.delayMs ?? 300)))
  const force = body?.force === true
  const onlyMissing = body?.onlyMissing !== false
  const targetSlug = typeof body?.slug === 'string' ? body.slug.trim() : ''
  const targetId = body?.id ? String(body.id).trim() : ''

  const db = await getDb()
  if (!db) {
    throw createError({ statusCode: 503, statusMessage: 'Database non disponibile' })
  }

  let entities: Array<{ id: string; slug: string; title: string; excerpt: string; content: string }> = []

  if (entityType === 'blog_post') {
    const rows = targetSlug
      ? extractRows(await db.execute(sql`
          SELECT
            id,
            slug,
            title,
            COALESCE(NULLIF(TRIM(excerpt), ''), NULLIF(TRIM(subtitle), ''), '') AS excerpt,
            COALESCE(content, '') AS content
          FROM blog_posts
          WHERE slug = ${targetSlug}
            AND UPPER(COALESCE(status, 'PUBLISHED')) = 'PUBLISHED'
          LIMIT 1
        `))
      : extractRows(await db.execute(sql`
          SELECT
            id,
            slug,
            title,
            COALESCE(NULLIF(TRIM(excerpt), ''), NULLIF(TRIM(subtitle), ''), '') AS excerpt,
            COALESCE(content, '') AS content
          FROM blog_posts
          WHERE slug IS NOT NULL AND slug <> ''
            AND UPPER(COALESCE(status, 'PUBLISHED')) = 'PUBLISHED'
          ORDER BY COALESCE(updated_at, created_at) DESC
          LIMIT ${limit} OFFSET ${offset}
        `))

    entities = rows.map((r: any) => ({
      id: String(r.id),
      slug: String(r.slug || '').trim(),
      title: String(r.title || ''),
      excerpt: String(r.excerpt || ''),
      content: String(r.content || '')
    }))
  } else {
    const rows = targetId && /^\d+$/.test(targetId)
      ? extractRows(await db.execute(sql`
          SELECT np.id, np.title, COALESCE(np.content, '') AS content
          FROM node_posts np
          LEFT JOIN nodes n ON n.id = np.node_id
          WHERE np.id = ${Number(targetId)}
            AND COALESCE(n.is_private, false) = false
          LIMIT 1
        `))
      : extractRows(await db.execute(sql`
          SELECT np.id, np.title, COALESCE(np.content, '') AS content
          FROM node_posts np
          LEFT JOIN nodes n ON n.id = np.node_id
          WHERE np.title IS NOT NULL AND np.title <> ''
            AND COALESCE(n.is_private, false) = false
          ORDER BY COALESCE(np.updated_at, np.created_at) DESC
          LIMIT ${limit} OFFSET ${offset}
        `))

    entities = rows.map((r: any) => ({
      id: String(r.id),
      slug: '',
      title: String(r.title || ''),
      excerpt: '',
      content: String(r.content || '')
    }))
  }

  const results: Array<Record<string, any>> = []
  let translatedCount = 0
  let skippedCount = 0
  let failedCount = 0

  for (const entity of entities) {
    for (const locale of locales) {
      if (onlyMissing && !force) {
        const existingVerified = extractRows(await db.execute(sql`
          SELECT 1
          FROM content_translations
          WHERE entity_type = ${entityType}
            AND entity_id = ${entity.id}
            AND locale = ${locale}
            AND quality_status = 'verified'
          LIMIT 1
        `).catch(() => []))
        if (existingVerified.length > 0) {
          skippedCount += 1
          results.push({ entityId: entity.id, slug: entity.slug, locale, status: 'skipped', reason: 'already-verified' })
          continue
        }
      }

      const res = await translateAndUpsertEntity(db, {
        entityType,
        entityId: entity.id,
        slug: entity.slug,
        locale,
        sourceLocale: DKP_PRIMARY_LOCALE,
        title: entity.title,
        excerpt: entity.excerpt,
        content: entity.content,
        force
      })

      if (res.status === 'translated') translatedCount += 1
      else if (res.status === 'skipped') skippedCount += 1
      else failedCount += 1

      results.push({
        entityId: entity.id,
        slug: entity.slug,
        ...res
      })

      if (delayMs > 0 && res.status !== 'skipped') {
        await sleep(delayMs)
      }
    }
  }

  return {
    ok: true,
    entityType,
    locales,
    offset,
    limit,
    processedEntities: entities.length,
    summary: {
      translated: translatedCount,
      skipped: skippedCount,
      failed: failedCount
    },
    nextOffset: entities.length === limit ? offset + limit : null,
    results
  }
})