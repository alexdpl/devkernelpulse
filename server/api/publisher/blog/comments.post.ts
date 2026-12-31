// server/api/publisher/blog/comments.post.ts
import { defineEventHandler, readBody, createError } from 'h3'
import { sql } from 'drizzle-orm'
import {
  consumePublisherQuotaAtomic,
  extractSqlRows,
  logPublisherAction,
  refundPublisherQuota,
  requirePublisherAuth
} from '~~/server/utils/publisherAuth'

export default defineEventHandler(async (event) => {
  const { db, ctx } = await requirePublisherAuth(event, 'blog:comment')

  const body = (await readBody(event).catch(() => ({}))) || {}
  const blogSlug = String(body.blogSlug || body.slug || '').trim()
  const content = String(body.content || '').trim()

  if (!blogSlug) {
    throw createError({ statusCode: 400, statusMessage: 'blogSlug obbligatorio.' })
  }
  if (content.length < 5 || content.length > 3000) {
    throw createError({ statusCode: 400, statusMessage: 'Il commento deve avere tra 5 e 3.000 caratteri.' })
  }

  const post = extractSqlRows(
    await db.execute(sql`SELECT id, slug FROM blog_posts WHERE slug = ${blogSlug} AND LOWER(COALESCE(status, '')) = 'published' LIMIT 1;`)
  )[0]
  if (!post?.id) {
    throw createError({ statusCode: 404, statusMessage: 'Articolo blog pubblicato non trovato.' })
  }

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS blog_comments (
      id SERIAL PRIMARY KEY,
      blog_slug VARCHAR(255) NOT NULL,
      author VARCHAR(255) NOT NULL,
      content TEXT NOT NULL,
      points INT DEFAULT 0,
      created_at TIMESTAMP DEFAULT NOW()
    )
  `)

  await consumePublisherQuotaAtomic(db, ctx)

  let inserted: any
  try {
    inserted = extractSqlRows(
      await db.execute(sql`
        INSERT INTO blog_comments (blog_slug, author, content)
        VALUES (${String(post.slug)}, ${ctx.username}, ${content})
        RETURNING id, blog_slug AS "blogSlug", author, content, created_at AS "createdAt";
      `)
    )[0]
  } catch (err) {
    await refundPublisherQuota(db, ctx)
    throw err
  }

  await logPublisherAction(db, ctx, 'blog_comment', 'blog_comments', inserted.id).catch((err) => {
    console.warn('[publisher/blog/comments] audit log failed after insert:', err?.message || err)
  })

  return {
    success: true,
    comment: inserted
  }
})