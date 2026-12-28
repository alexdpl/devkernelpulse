// server/api/publisher/nodes/comments.post.ts
import { defineEventHandler, readBody, createError } from 'h3'
import { sql } from 'drizzle-orm'
import {
  assertPublisherQuota,
  extractSqlRows,
  logPublisherAction,
  requirePublisherAuth
} from '~~/server/utils/publisherAuth'

export default defineEventHandler(async (event) => {
  const { db, ctx } = await requirePublisherAuth(event, 'node:comment')
  assertPublisherQuota(ctx)

  const body = (await readBody(event).catch(() => ({}))) || {}
  const postId = Number(body.postId || body.threadId)
  const parentId = body.parentId ? Number(body.parentId) : null
  const content = String(body.content || '').trim()

  if (!Number.isSafeInteger(postId) || postId <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'postId obbligatorio e numerico.' })
  }
  if (parentId !== null && (!Number.isSafeInteger(parentId) || parentId <= 0)) {
    throw createError({ statusCode: 400, statusMessage: 'parentId non valido.' })
  }
  if (content.length < 5 || content.length > 5000) {
    throw createError({ statusCode: 400, statusMessage: 'Il commento deve avere tra 5 e 5.000 caratteri.' })
  }

  const targetPost = extractRows(
    await db.execute(sql`SELECT id, is_locked AS "isLocked" FROM node_posts WHERE id = ${postId} LIMIT 1;`)
  )[0]
  if (!targetPost?.id) {
    throw createError({ statusCode: 404, statusMessage: 'Thread non trovato.' })
  }
  if (targetPost.isLocked) {
    throw createError({ statusCode: 403, statusMessage: 'Thread bloccato.' })
  }

  if (parentId !== null) {
    const parentRow = extractRows(
      await db.execute(sql`SELECT id FROM node_comments WHERE id = ${parentId} AND post_id = ${postId} LIMIT 1;`)
    )[0]
    if (!parentRow?.id) {
      throw createError({ statusCode: 400, statusMessage: 'Il commento padre non appartiene a questo thread.' })
    }
  }

  const inserted = extractRows(
    await db.execute(sql`
      INSERT INTO node_comments (post_id, author_id, parent_id, content, karma_score)
      VALUES (${postId}, ${ctx.userId}, ${parentId}, ${content}, 1)
      RETURNING id, post_id AS "postId", author_id AS "authorId", parent_id AS "parentId", content, created_at AS "createdAt";
    `)
  )[0]

  await db.execute(sql`
    UPDATE node_posts
    SET comments_count = COALESCE(comments_count, 0) + 1
    WHERE id = ${postId};
  `)

  await logPublisherAction(db, ctx, 'node_comment', 'node_comments', inserted.id)

  return {
    success: true,
    comment: {
      ...inserted,
      authorUsername: ctx.username
    }
  }
})

function extractRows(res: any): any[] {
  return extractSqlRows(res)
}