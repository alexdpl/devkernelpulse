// server/api/admin/cron/translator-sync.post.ts
import { defineEventHandler, readBody, createError } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '../../../utils/db'
import {
  DKP_PRIMARY_LOCALE,
  translateAndUpsertEntity,
  type DkpLocale,
  type DkpTranslatableEntityType
} from '../../../utils/contentTranslations'
import { resolveAutoTranslateLocales } from '../../../utils/translationHooks'

interface SyncJob {
  reason: 'retry' | 'missing'
  entityType: DkpTranslatableEntityType
  entityId: string
  slug: string
  locale: DkpLocale
  title: string
  excerpt: string
  content: string
}

let isSyncRunning = false

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export default defineEventHandler(async (event) => {
  if (isSyncRunning) {
    return { ok: true, skipped: true, reason: 'already-running' }
  }

  const body = (await readBody(event).catch(() => ({}))) as Record<string, any>
  const locales = resolveAutoTranslateLocales(body?.locales)
  if (locales.length === 0) {
    throw createError({ statusCode: 400, statusMessage: 'Nessuna lingua secondaria valida.' })
  }

  const limit = Math.min(12, Math.max(1, Number(body?.limit || 4)))
  const delayMs = Math.min(5000, Math.max(0, Number(body?.delayMs ?? 400)))
  const includeThreads = body?.includeThreads !== false
  const dryRun = body?.dryRun === true

  const db = await getDb()
  if (!db) {
    throw createError({ statusCode: 503, statusMessage: 'Database non disponibile.' })
  }

  isSyncRunning = true
  try {
    const jobs: SyncJob[] = []
    const seenKeys = new Set<string>()
    const localeSet = new Set<string>(locales)

    const pushJob = (job: SyncJob) => {
      if (jobs.length >= limit) return
      const key = `${job.entityType}:${job.entityId}:${job.locale}`
      if (seenKeys.has(key)) return
      seenKeys.add(key)
      jobs.push(job)
    }

    // 1. Prima recupera eventuali traduzioni blog_post stale/failed
    const staleBlogRows = extractRows(await db.execute(sql`
      SELECT
        ct.entity_id AS "entityId",
        ct.locale,
        bp.slug,
        bp.title,
        COALESCE(NULLIF(TRIM(bp.excerpt), ''), NULLIF(TRIM(bp.subtitle), ''), '') AS excerpt,
        COALESCE(bp.content, '') AS content
      FROM content_translations ct
      INNER JOIN blog_posts bp ON ct.entity_id = bp.id::text
      WHERE ct.entity_type = 'blog_post'
        AND ct.quality_status IN ('stale', 'failed')
        AND UPPER(COALESCE(bp.status, 'PUBLISHED')) = 'PUBLISHED'
        AND bp.slug IS NOT NULL AND bp.slug <> ''
      ORDER BY ct.updated_at ASC
      LIMIT ${limit * 3};
    `).catch(() => []))

    for (const r of staleBlogRows) {
      const loc = String(r.locale || '').toUpperCase() as DkpLocale
      if (!localeSet.has(loc)) continue
      pushJob({
        reason: 'retry',
        entityType: 'blog_post',
        entityId: String(r.entityId),
        slug: String(r.slug || '').trim(),
        locale: loc,
        title: String(r.title || ''),
        excerpt: String(r.excerpt || ''),
        content: String(r.content || '')
      })
    }

    // 2. Recupera eventuali traduzioni node_thread stale/failed
    if (includeThreads && jobs.length < limit) {
      const staleThreadRows = extractRows(await db.execute(sql`
        SELECT
          ct.entity_id AS "entityId",
          ct.locale,
          np.title,
          COALESCE(np.content, '') AS content
        FROM content_translations ct
        INNER JOIN node_posts np ON ct.entity_id = np.id::text
        LEFT JOIN nodes n ON n.id = np.node_id
        WHERE ct.entity_type = 'node_thread'
          AND ct.quality_status IN ('stale', 'failed')
          AND COALESCE(n.is_private, false) = false
          AND COALESCE(np.is_locked, false) = false
        ORDER BY ct.updated_at ASC
        LIMIT ${limit * 3};
      `).catch(() => []))

      for (const r of staleThreadRows) {
        const loc = String(r.locale || '').toUpperCase() as DkpLocale
        if (!localeSet.has(loc)) continue
        pushJob({
          reason: 'retry',
          entityType: 'node_thread',
          entityId: String(r.entityId),
          slug: '',
          locale: loc,
          title: String(r.title || ''),
          excerpt: '',
          content: String(r.content || '')
        })
      }
    }

    // 3. Colma blog_post pubblicati privi di traduzione per le lingue target
    for (const loc of locales) {
      if (jobs.length >= limit) break
      const remaining = limit - jobs.length
      const missingBlogRows = extractRows(await db.execute(sql`
        SELECT
          bp.id,
          bp.slug,
          bp.title,
          COALESCE(NULLIF(TRIM(bp.excerpt), ''), NULLIF(TRIM(bp.subtitle), ''), '') AS excerpt,
          COALESCE(bp.content, '') AS content
        FROM blog_posts bp
        WHERE bp.slug IS NOT NULL AND bp.slug <> ''
          AND UPPER(COALESCE(bp.status, 'PUBLISHED')) = 'PUBLISHED'
          AND NOT EXISTS (
            SELECT 1 FROM content_translations ct
            WHERE ct.entity_type = 'blog_post'
              AND ct.entity_id = bp.id::text
              AND ct.locale = ${loc}
          )
        ORDER BY COALESCE(bp.updated_at, bp.created_at) DESC
        LIMIT ${remaining};
      `).catch(() => []))

      for (const r of missingBlogRows) {
        pushJob({
          reason: 'missing',
          entityType: 'blog_post',
          entityId: String(r.id),
          slug: String(r.slug || '').trim(),
          locale: loc,
          title: String(r.title || ''),
          excerpt: String(r.excerpt || ''),
          content: String(r.content || '')
        })
      }
    }

    // 4. Colma node_thread pubblici privi di traduzione
    if (includeThreads && jobs.length < limit) {
      for (const loc of locales) {
        if (jobs.length >= limit) break
        const remaining = limit - jobs.length
        const missingThreadRows = extractRows(await db.execute(sql`
          SELECT np.id, np.title, COALESCE(np.content, '') AS content
          FROM node_posts np
          LEFT JOIN nodes n ON n.id = np.node_id
          WHERE np.title IS NOT NULL AND np.title <> ''
            AND COALESCE(n.is_private, false) = false
            AND COALESCE(np.is_locked, false) = false
            AND NOT EXISTS (
              SELECT 1 FROM content_translations ct
              WHERE ct.entity_type = 'node_thread'
                AND ct.entity_id = np.id::text
                AND ct.locale = ${loc}
            )
          ORDER BY COALESCE(np.updated_at, np.created_at) DESC
          LIMIT ${remaining};
        `).catch(() => []))

        for (const r of missingThreadRows) {
          pushJob({
            reason: 'missing',
            entityType: 'node_thread',
            entityId: String(r.id),
            slug: '',
            locale: loc,
            title: String(r.title || ''),
            excerpt: '',
            content: String(r.content || '')
          })
        }
      }
    }

    if (dryRun) {
      return {
        ok: true,
        dryRun: true,
        locales,
        limit,
        planned: jobs.map((j) => ({
          reason: j.reason,
          entityType: j.entityType,
          entityId: j.entityId,
          slug: j.slug,
          locale: j.locale
        }))
      }
    }

    const results: Array<Record<string, any>> = []
    let translated = 0
    let skipped = 0
    let failed = 0

    for (let i = 0; i < jobs.length; i++) {
      const job = jobs[i]!
      const res = await translateAndUpsertEntity(db, {
        entityType: job.entityType,
        entityId: job.entityId,
        slug: job.slug,
        locale: job.locale,
        sourceLocale: DKP_PRIMARY_LOCALE,
        title: job.title,
        excerpt: job.excerpt,
        content: job.content,
        force: false
      })
      if (res.status === 'translated') translated++
      else if (res.status === 'skipped') skipped++
      else failed++

      results.push({
        reason: job.reason,
        entityType: job.entityType,
        entityId: job.entityId,
        slug: job.slug,
        ...res
      })

      if (i < jobs.length - 1 && delayMs > 0 && res.status !== 'skipped') {
        await sleep(delayMs)
      }
    }

    return {
      ok: true,
      locales,
      limit,
      processed: jobs.length,
      summary: { translated, skipped, failed },
      results
    }
  } finally {
    isSyncRunning = false
  }
})