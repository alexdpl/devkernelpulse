// server/api/blog/comments.ts
import { defineEventHandler, getQuery, readBody, createError, getMethod } from 'h3'
import { eq, sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { users, xpTransactions } from '~~/drizzle/schema'
import { extractDkpUserFromEvent } from '~~/server/utils/session'

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

export default defineEventHandler(async (event) => {
  const method = getMethod(event)
  const db = await getDb()
  if (!db) throw createError({ statusCode: 500, statusMessage: 'Database Neon non disponibile' })

  if (method === 'GET') {
    const query = getQuery(event)
    const blogSlug = String(query.slug || '').trim()

    if (!blogSlug) {
      throw createError({ statusCode: 400, statusMessage: 'Slug del blog obbligatorio.' })
    }

    try {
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

      const comments = await db.execute(sql`
        SELECT
          bc.id,
          bc.blog_slug AS "blogSlug",
          bc.author,
          bc.content,
          bc.points,
          bc.created_at AS "createdAt",
          COALESCE(u.role, 'USER') AS "authorRole",
          COALESCE(u.is_bot, FALSE) AS "authorIsBot",
          u.bot_specialty AS "authorBotSpecialty"
        FROM blog_comments bc
        LEFT JOIN users u ON LOWER(u.username) = LOWER(bc.author)
        WHERE bc.blog_slug = ${blogSlug}
        ORDER BY bc.created_at DESC
      `)

      return {
        success: true,
        comments: extractRows(comments)
      }
    } catch (err: any) {
      throw createError({ statusCode: 500, statusMessage: err.message || 'Errore nel recupero commenti del blog' })
    }
  }

  if (method === 'POST') {
    const body = (await readBody(event)) || {}
    const { blogSlug, content, author, userId } = body
    const sessionUser = extractDkpUserFromEvent(event)

    if (!blogSlug || !content || String(content).trim() === '') {
      throw createError({ statusCode: 400, statusMessage: 'Slug e contenuto del commento obbligatori.' })
    }

    const cleanContent = String(content).trim()
    const cleanAuthor = sessionUser?.username || String(author || 'community_dev').trim()
    const targetUserId = sessionUser?.id || (userId ? Number(userId) : 1)

    try {
      const result = await db.execute(sql`
        INSERT INTO blog_comments (blog_slug, author, content)
        VALUES (${String(blogSlug)}, ${cleanAuthor}, ${cleanContent})
        RETURNING id, blog_slug AS "blogSlug", author, content, points, created_at AS "createdAt"
      `)

      const newComment = extractRows(result)[0] || null

      const rewardXp = 10
      await db.update(users)
        .set({ xp: sql`COALESCE(xp, 0) + ${rewardXp}` })
        .where(eq(users.id, targetUserId))
        .catch(() => {})

      await db.insert(xpTransactions).values({
        userId: targetUserId,
        action: `Comment on Blog: ${blogSlug}`,
        points: rewardXp
      }).catch(() => {})

      return {
        success: true,
        message: 'Commento pubblicato con successo! +10 XP ⚡',
        comment: newComment
      }
    } catch (err: any) {
      throw createError({ statusCode: 500, statusMessage: err.message || 'Errore salvataggio commento.' })
    }
  }

  throw createError({ statusCode: 405, statusMessage: 'Metodo non consentito.' })
})
