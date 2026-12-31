// server/api/publisher/blog/posts/[slug].put.ts
import { defineEventHandler, getRouterParam, readBody, createError } from 'h3'
import { sql } from 'drizzle-orm'
import {
  consumePublisherQuotaAtomic,
  extractSqlRows,
  logPublisherAction,
  refundPublisherQuota,
  requirePublisherAuth
} from '~~/server/utils/publisherAuth'
import { BlockchainService } from '~~/server/utils/blockchainService'
import { submitUrlsToIndexNow } from '~~/server/utils/indexnow'
import { markStaleTranslationsIfHashChanged, scheduleEntityTranslation } from '~~/server/utils/translationHooks'

const ALLOWED_STATUS = new Set(['published', 'draft', 'pending_vault'])

export default defineEventHandler(async (event) => {
  const { db, ctx } = await requirePublisherAuth(event, 'blog:write')

  const rawParam = String(getRouterParam(event, 'slug') || '').trim()
  if (!rawParam) {
    throw createError({ statusCode: 400, statusMessage: 'ID o slug articolo mancante.' })
  }

  const body = (await readBody(event).catch(() => ({}))) || {}
  const isNumericId = /^\d+$/.test(rawParam)
  const whereClause = isNumericId
    ? sql`(id = ${Number(rawParam)} OR slug = ${rawParam})`
    : sql`slug = ${rawParam}`

  const existing = extractSqlRows(
    await db.execute(sql`SELECT * FROM blog_posts WHERE ${whereClause} LIMIT 1;`)
  )[0]
  if (!existing?.id) {
    throw createError({ statusCode: 404, statusMessage: 'Articolo non trovato.' })
  }

  if (Number(existing.author_id) !== ctx.userId) {
    throw createError({ statusCode: 403, statusMessage: 'Il publisher può modificare solo i propri articoli.' })
  }

  const nextTitle = body.title !== undefined ? String(body.title).trim() : String(existing.title || '')
  const nextContent = body.content !== undefined ? String(body.content).trim() : String(existing.content || '')
  const nextExcerpt = (body.excerpt ?? body.summary) !== undefined
    ? String(body.excerpt ?? body.summary).trim().slice(0, 600)
    : existing.excerpt

  if (nextTitle.length < 3 || nextTitle.length > 255) {
    throw createError({ statusCode: 400, statusMessage: 'Titolo non valido (3-255 caratteri).' })
  }
  if (nextContent.length < 20 || nextContent.length > 100000) {
    throw createError({ statusCode: 400, statusMessage: 'Contenuto non valido (20-100.000 caratteri).' })
  }

  let nextStatus = String(existing.status || 'published')
  if (body.status !== undefined) {
    const reqStatus = String(body.status).trim().toLowerCase()
    if (!ALLOWED_STATUS.has(reqStatus)) {
      throw createError({ statusCode: 400, statusMessage: 'Stato non consentito.' })
    }
    nextStatus = reqStatus
  }

  await consumePublisherQuotaAtomic(db, ctx)

  let updated: any
  try {
    updated = extractSqlRows(
      await db.execute(sql`
        UPDATE blog_posts
        SET
          title = ${nextTitle},
          content = ${nextContent},
          excerpt = ${nextExcerpt},
          status = ${nextStatus},
          updated_at = NOW()
        WHERE id = ${Number(existing.id)} AND author_id = ${ctx.userId}
        RETURNING *;
      `)
    )[0]
  } catch (err) {
    await refundPublisherQuota(db, ctx)
    throw err
  }

  const proof = await BlockchainService.notarizeEntity(db, {
    entityType: 'blog',
    entityId: Number(existing.id),
    title: nextTitle,
    content: nextContent
  }).catch(() => null)

  await logPublisherAction(db, ctx, 'blog_update', 'blog_posts', Number(existing.id)).catch((err) => {
    console.warn('[publisher/blog/posts/update] audit log failed after update:', err?.message || err)
  })

  const cleanExcerpt = String(nextExcerpt || '').trim()
  await markStaleTranslationsIfHashChanged(db, {
    entityType: 'blog_post',
    entityId: Number(existing.id),
    title: nextTitle,
    excerpt: cleanExcerpt,
    content: nextContent
  }).catch(() => 0)

  const relativePath = `/blog/${encodeURIComponent(String(updated.slug))}`
  if (nextStatus.trim().toLowerCase() === 'published') {
    submitUrlsToIndexNow([relativePath]).catch(() => null)
    if (updated?.slug) {
      scheduleEntityTranslation(event, db, {
        entityType: 'blog_post',
        entityId: Number(existing.id),
        slug: String(updated.slug).trim(),
        title: nextTitle,
        excerpt: cleanExcerpt,
        content: nextContent
      })
    }
  }

  const fullUrl = `https://devkernelpulse.org${relativePath}`
  return {
    success: true,
    url: fullUrl,
    canonicalUrl: fullUrl,
    data: {
      ...updated,
      vaultHash: proof?.vaultHash || updated.vault_hash || null,
      vaultBlockNumber: proof?.blockNumber ?? updated.vault_block_number ?? null
    }
  }
})