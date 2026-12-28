// server/api/nodes/comments/index.post.ts
import { defineEventHandler, readBody, createError } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { extractDkpUserFromEvent } from '~~/server/utils/session'
import { resolveNormalizedRole } from '~~/server/utils/rbac'
import { awardNodeXpAndBadges, GamificationRules } from '~~/server/utils/gamification'
import { runSentinelPipeline } from '~~/server/utils/sentinelNetwork'

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

export default defineEventHandler(async (event) => {
  const sessionUser = event.context.user || extractDkpUserFromEvent(event)
  const sessionUserId = Number(sessionUser?.id)
  if (!sessionUser || !Number.isSafeInteger(sessionUserId) || sessionUserId <= 0) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Devi effettuare il login per rispondere a una discussione.'
    })
  }

  const db = await getDb()
  if (!db) {
    throw createError({ statusCode: 500, statusMessage: 'Database non disponibile.' })
  }

  const body = (await readBody(event).catch(() => ({}))) || {}
  const postId = Number(body.postId)
  const parentId = body.parentId ? Number(body.parentId) : null
  const content = String(body.content || '').trim()

  if (!Number.isSafeInteger(postId) || postId <= 0 || !content) {
    throw createError({ statusCode: 400, statusMessage: 'Post ID e contenuto sono obbligatori.' })
  }
  if (parentId !== null && (!Number.isSafeInteger(parentId) || parentId <= 0)) {
    throw createError({ statusCode: 400, statusMessage: 'parentId non valido.' })
  }
  if (content.length > 5000) {
    throw createError({ statusCode: 400, statusMessage: 'La risposta supera il limite massimo di 5.000 caratteri.' })
  }

  try {
    const dbUser = extractRows(
      await db.execute(sql`SELECT id, username, role FROM users WHERE id = ${sessionUserId} LIMIT 1;`)
    )[0]
    if (!dbUser?.id) {
      throw createError({ statusCode: 401, statusMessage: 'Sessione non valida o utente inesistente.' })
    }
    const authorId = Number(dbUser.id)

    const targetPost = extractRows(
      await db.execute(sql`SELECT id, is_locked AS "isLocked" FROM node_posts WHERE id = ${postId} LIMIT 1;`)
    )[0]
    if (!targetPost?.id) {
      throw createError({ statusCode: 404, statusMessage: 'Thread non trovato.' })
    }
    if (targetPost.isLocked) {
      throw createError({ statusCode: 403, statusMessage: 'Questo thread è bloccato e non accetta nuove risposte.' })
    }

    if (parentId !== null) {
      const parentRow = extractRows(
        await db.execute(sql`SELECT id FROM node_comments WHERE id = ${parentId} AND post_id = ${postId} LIMIT 1;`)
      )[0]
      if (!parentRow?.id) {
        throw createError({ statusCode: 400, statusMessage: 'Il commento padre non appartiene a questo thread.' })
      }
    }

    const insertResult: any = await db.execute(sql`
      INSERT INTO node_comments (post_id, author_id, parent_id, content, karma_score)
      VALUES (${postId}, ${authorId}, ${parentId}, ${content}, 1)
      RETURNING id, created_at
    `)

    const newComment = extractRows(insertResult)[0]
    if (!newComment) {
      throw new Error('Impossibile recuperare il commento appena inserito.')
    }

    await db.execute(sql`
      UPDATE node_posts
      SET comments_count = COALESCE(comments_count, 0) + 1
      WHERE id = ${postId}
    `)

    const sentinelTask = runSentinelPipeline({
      targetType: 'node_comment',
      targetId: Number(newComment.id),
      postId,
      authorId,
      content
    }).catch((err) => console.error('[SENTINEL PIPELINE ERROR]:', err?.message))

    if (typeof (event as any).waitUntil === 'function') {
      ;(event as any).waitUntil(sentinelTask)
    }

    if (resolveNormalizedRole(dbUser.role, dbUser.username) !== 'publisher') {
      try {
        await awardNodeXpAndBadges(authorId, `Risposta al Thread #${postId}`, GamificationRules.NEW_COMMENT)
      } catch (xpErr) {
        console.warn('⚠️ Errore XP commento:', xpErr)
      }
    }

    return {
      success: true,
      message: 'Risposta pubblicata con successo.',
      data: {
        id: newComment.id,
        createdAt: newComment.created_at
      }
    }
  } catch (error: any) {
    if (error?.statusCode) throw error
    console.error('💥 [NODE COMMENT POST ERROR]:', error?.message)
    throw createError({ statusCode: 500, statusMessage: error.message || 'Errore durante la pubblicazione del commento.' })
  }
})