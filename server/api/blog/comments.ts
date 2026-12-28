// server/api/blog/comments.ts
import { defineEventHandler, getQuery, readBody, createError, getMethod } from 'h3'
import { eq, sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { users, xpTransactions } from '~~/drizzle/schema'
import { extractDkpUserFromEvent } from '~~/server/utils/session'
import { resolveNormalizedRole } from '~~/server/utils/rbac'

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

export default defineEventHandler(async (event) => {
  const method = getMethod(event)
  const db = await getDb()
  if (!db) throw createError({ statusCode: 500, statusMessage: 'Database Neon non disponibile' })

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

  if (method === 'GET') {
    const query = getQuery(event)
    const blogSlug = String(query.slug || '').trim()

    if (!blogSlug) {
      throw createError({ statusCode: 400, statusMessage: 'Slug del blog obbligatorio.' })
    }

    try {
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
    const sessionUser = extractDkpUserFromEvent(event)
    const sessionUserId = Number(sessionUser?.id)
    if (!sessionUser || !Number.isSafeInteger(sessionUserId) || sessionUserId <= 0) {
      throw createError({ statusCode: 401, statusMessage: 'Devi effettuare il login per commentare un articolo.' })
    }

    const body = (await readBody(event).catch(() => ({}))) || {}
    const cleanSlug = String(body.blogSlug || '').trim()
    const cleanContent = String(body.content || '').trim()

    if (!cleanSlug || !cleanContent) {
      throw createError({ statusCode: 400, statusMessage: 'Slug e contenuto del commento obbligatori.' })
    }
    if (cleanContent.length > 5000) {
      throw createError({ statusCode: 400, statusMessage: 'Il commento supera i 5.000 caratteri.' })
    }

    const dbUser = extractRows(
      await db.execute(sql`SELECT id, username, role FROM users WHERE id = ${sessionUserId} LIMIT 1;`)
    )[0]
    if (!dbUser?.id) {
      throw createError({ statusCode: 401, statusMessage: 'Sessione non valida o utente inesistente.' })
    }

    const existingPost = extractRows(
      await db.execute(sql`SELECT id FROM blog_posts WHERE slug = ${cleanSlug} LIMIT 1;`)
    )[0]
    if (!existingPost?.id) {
      throw createError({ statusCode: 404, statusMessage: 'Articolo blog non trovato.' })
    }

    try {
      const result = await db.execute(sql`
        INSERT INTO blog_comments (blog_slug, author, content)
        VALUES (${cleanSlug}, ${String(dbUser.username)}, ${cleanContent})
        RETURNING id, blog_slug AS "blogSlug", author, content, points, created_at AS "createdAt"
      `)

      const newComment = extractRows(result)[0] || null
      const isPublisher = resolveNormalizedRole(dbUser.role, dbUser.username) === 'publisher'

      if (!isPublisher) {
        const rewardXp = 10
        await db.update(users)
          .set({ xp: sql`COALESCE(xp, 0) + ${rewardXp}` })
          .where(eq(users.id, Number(dbUser.id)))
          .catch(() => {})

        await db.insert(xpTransactions).values({
          userId: Number(dbUser.id),
          action: `Comment on Blog: ${cleanSlug}`,
          points: rewardXp
        }).catch(() => {})
      }

      return {
        success: true,
        message: isPublisher
          ? 'Commento pubblicato con successo.'
          : 'Commento pubblicato con successo! +10 XP ⚡',
        comment: newComment
      }
    } catch (err: any) {
      throw createError({ statusCode: 500, statusMessage: err.message || 'Errore salvataggio commento.' })
    }
  }

  throw createError({ statusCode: 405, statusMessage: 'Metodo non consentito.' })
})