// server/api/user/nodes/activity.get.ts
import { defineEventHandler, getQuery, setResponseHeaders, createError } from 'h3'
import { extractDkpUserFromEvent } from '~~/server/utils/session'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'

export default defineEventHandler(async (event) => {
  setResponseHeaders(event, {
    'X-Cloud-Region': 'europe-west4',
    'Cache-Control': 'no-cache, no-store, must-revalidate'
  })

  const query = getQuery(event)
  const sessionUser = extractDkpUserFromEvent(event)
  const sessionUserId = Number(sessionUser?.id || 0)
  const ctxUserId = Number((event.context as any)?.user?.id || (event.context as any)?.auth?.user?.id || 0)
  const queryUserId = Number(query.userId || 0)

  const validQuery = Number.isSafeInteger(queryUserId) && queryUserId > 0 ? queryUserId : null
  const validSession = Number.isSafeInteger(sessionUserId) && sessionUserId > 0 ? sessionUserId : null
  const validCtx = Number.isSafeInteger(ctxUserId) && ctxUserId > 0 ? ctxUserId : null
  const userId = validQuery ?? validSession ?? validCtx

  if (!userId) {
    return {
      success: true,
      authenticated: false,
      data: { threads: [], comments: [] }
    }
  }

  try {
    const db = getDb()
    if (!db) {
      return { 
        success: true, 
        data: { threads: [], comments: [] } 
      }
    }

    // 1. Thread aperti dall'utente corrente (con LEFT JOIN di sicurezza)
    const threadsResult: any = await db.execute(sql`
      SELECT 
        p.id,
        p.title,
        p.karma_score AS "karmaScore",
        p.comments_count AS "commentsCount",
        p.created_at AS "createdAt",
        n.name AS "nodeName",
        n.slug AS "nodeSlug"
      FROM node_posts p
      LEFT JOIN nodes n ON p.node_id = n.id
      WHERE p.author_id = ${userId}
      ORDER BY p.created_at DESC;
    `)

    // 2. Commenti/Risposte inviate dall'utente corrente (con titolo post associato)
    const commentsResult: any = await db.execute(sql`
      SELECT 
        c.id,
        c.post_id AS "postId",
        c.content,
        c.karma_score AS "karmaScore",
        c.created_at AS "createdAt",
        p.title AS "postTitle"
      FROM node_comments c
      LEFT JOIN node_posts p ON c.post_id = p.id
      WHERE c.author_id = ${userId}
      ORDER BY c.created_at DESC;
    `)

    const threads = Array.isArray(threadsResult) ? threadsResult : (threadsResult?.rows || [])
    const comments = Array.isArray(commentsResult) ? commentsResult : (commentsResult?.rows || [])

    return {
      success: true,
      data: {
        threads,
        comments
      }
    }
  } catch (err: any) {
    console.error('❌ [USER NODES ACTIVITY GET ERROR]:', err?.message || err)
    return {
      success: false,
      message: 'Errore durante il recupero delle attività dei nodi utente.',
      data: { threads: [], comments: [] }
    }
  }
})