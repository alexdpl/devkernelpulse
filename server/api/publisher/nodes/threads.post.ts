// server/api/publisher/nodes/threads.post.ts
import { defineEventHandler, readBody, createError } from 'h3'
import { sql } from 'drizzle-orm'
import {
  consumePublisherQuotaAtomic,
  extractSqlRows,
  logPublisherAction,
  normalizeTagsList,
  refundPublisherQuota,
  requirePublisherAuth
} from '~~/server/utils/publisherAuth'
import { submitUrlsToIndexNow } from '~~/server/utils/indexnow'
import { scheduleEntityTranslation } from '~~/server/utils/translationHooks'

export default defineEventHandler(async (event) => {
  const { db, ctx } = await requirePublisherAuth(event, 'node:write')

  const body = (await readBody(event).catch(() => ({}))) || {}
  const cleanTitle = String(body.title || '').trim()
  const cleanContent = String(body.content || '').trim()
  const cleanTags = normalizeTagsList(body.tags, 12)
  const tagsJson = JSON.stringify(cleanTags)

  if (cleanTitle.length < 3 || cleanTitle.length > 255) {
    throw createError({ statusCode: 400, statusMessage: 'Il titolo deve avere tra 3 e 255 caratteri.' })
  }
  if (cleanContent.length < 10 || cleanContent.length > 50000) {
    throw createError({ statusCode: 400, statusMessage: 'Il contenuto deve avere tra 10 e 50.000 caratteri.' })
  }

  let nodeRow: any = null
  if (body.nodeId && Number.isSafeInteger(Number(body.nodeId)) && Number(body.nodeId) > 0) {
    nodeRow = extractSqlRows(
      await db.execute(sql`SELECT id, slug, name FROM nodes WHERE id = ${Number(body.nodeId)} AND COALESCE(is_private, false) = false LIMIT 1;`)
    )[0]
  } else if (body.nodeSlug) {
    const slug = String(body.nodeSlug).trim()
    nodeRow = extractSqlRows(
      await db.execute(sql`SELECT id, slug, name FROM nodes WHERE LOWER(slug) = LOWER(${slug}) AND COALESCE(is_private, false) = false LIMIT 1;`)
    )[0]
  }

  if (!nodeRow?.id) {
    throw createError({ statusCode: 404, statusMessage: 'Nodo pubblico non trovato. Usa GET /api/publisher/targets.' })
  }

  // Idempotenza per stesso autore, nodo e titolo
  const duplicate = extractSqlRows(
    await db.execute(sql`
      SELECT id, node_id AS "nodeId", author_id AS "authorId", title, content, created_at AS "createdAt"
      FROM node_posts
      WHERE node_id = ${Number(nodeRow.id)}
        AND author_id = ${ctx.userId}
        AND LOWER(TRIM(title)) = LOWER(${cleanTitle})
      ORDER BY id ASC
      LIMIT 1;
    `)
  )[0]

  if (duplicate?.id) {
    return {
      success: true,
      idempotent: true,
      threadId: Number(duplicate.id),
      nodeUrl: `https://devkernelpulse.org/nodes/n/${encodeURIComponent(String(nodeRow.slug))}`,
      data: duplicate
    }
  }

  await db.execute(sql`ALTER TABLE node_posts ADD COLUMN IF NOT EXISTS tags JSONB DEFAULT '[]'::jsonb;`).catch(() => null)

  await consumePublisherQuotaAtomic(db, ctx)

  let inserted: any
  try {
    inserted = extractSqlRows(
      await db.execute(sql`
        INSERT INTO node_posts (
          node_id, author_id, title, content, tags,
          is_pinned, is_locked, karma_score, comments_count
        ) VALUES (
          ${Number(nodeRow.id)}, ${ctx.userId}, ${cleanTitle}, ${cleanContent}, ${tagsJson}::jsonb,
          false, false, 1, 0
        )
        RETURNING id, node_id AS "nodeId", author_id AS "authorId", title, content, karma_score AS "karmaScore", comments_count AS "commentsCount", created_at AS "createdAt";
      `)
    )[0]
  } catch (err) {
    await refundPublisherQuota(db, ctx)
    throw err
  }

  await logPublisherAction(db, ctx, 'node_thread', 'node_posts', inserted.id).catch((err) => {
    console.warn('[publisher/nodes/threads] audit log failed after insert:', err?.message || err)
  })
  const nodePath = `/nodes/n/${encodeURIComponent(String(nodeRow.slug))}`
  submitUrlsToIndexNow([nodePath]).catch(() => null)
  scheduleEntityTranslation(event, db, {
    entityType: 'node_thread',
    entityId: inserted.id,
    nodeId: Number(nodeRow.id),
    title: cleanTitle,
    content: cleanContent
  })

  return {
    success: true,
    threadId: Number(inserted.id),
    nodeUrl: `https://devkernelpulse.org${nodePath}`,
    data: inserted
  }
})