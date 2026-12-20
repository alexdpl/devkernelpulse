// server/api/pulse/user-stories.get.ts
import { defineEventHandler, setResponseHeaders } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { extractDkpUserFromEvent } from '~~/server/utils/session'

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

function emptyTelemetry() {
  return {
    dbLatencyMs: 0,
    userStoriesCount: 0,
    userPointsTotal: 0,
    userXpEarned: 0,
    globalFeedTotal: 0,
    sections: { news: 0, ask: 0, show: 0, jobs: 0 }
  }
}

export default defineEventHandler(async (event) => {
  setResponseHeaders(event, {
    'X-Cloud-Region': 'europe-west4',
    'Cache-Control': 'no-cache, no-store, must-revalidate'
  })

  const t0 = performance.now()
  const sessionUser = extractDkpUserFromEvent(event)
  const rawUserId = Number(sessionUser?.id)
  const userId = Number.isSafeInteger(rawUserId) && rawUserId > 0 ? rawUserId : 0
  const username = userId > 0 ? String(sessionUser?.username || '').trim().replace(/^@+/, '') : ''

  try {
    const db = await getDb()
    if (!db) {
      return {
        success: false,
        message: 'Database Neon non disponibile.',
        data: [],
        stories: [],
        telemetry: emptyTelemetry()
      }
    }

    // 1. Segnali personali (solo per sessione autenticata verificata)
    let userPosts: any[] = []
    if (userId > 0 && username) {
      const res = await db.execute(sql`
        SELECT
          id,
          slug,
          title,
          COALESCE(url, original_url) AS url,
          domain,
          LOWER(COALESCE(type, category, 'news')) AS type,
          content,
          COALESCE(author, hn_by, 'community') AS author,
          author_id AS "authorId",
          COALESCE(points, hn_points, 1)::int AS points,
          COALESCE(comments_count, 0)::int AS "commentsCount",
          COALESCE(xp_awarded, 15)::int AS "xpAwarded",
          vault_hash AS "vaultHash",
          created_at AS "createdAt"
        FROM hn_stories
        WHERE author_id = ${userId} OR LOWER(COALESCE(author, '')) = LOWER(${username})
        ORDER BY created_at DESC
        LIMIT 100;
      `)
      userPosts = extractRows(res)
    } else if (userId > 0) {
      const res = await db.execute(sql`
        SELECT
          id,
          slug,
          title,
          COALESCE(url, original_url) AS url,
          domain,
          LOWER(COALESCE(type, category, 'news')) AS type,
          content,
          COALESCE(author, hn_by, 'community') AS author,
          author_id AS "authorId",
          COALESCE(points, hn_points, 1)::int AS points,
          COALESCE(comments_count, 0)::int AS "commentsCount",
          COALESCE(xp_awarded, 15)::int AS "xpAwarded",
          vault_hash AS "vaultHash",
          created_at AS "createdAt"
        FROM hn_stories
        WHERE author_id = ${userId}
        ORDER BY created_at DESC
        LIMIT 100;
      `)
      userPosts = extractRows(res)
    }

    // 2. Conteggi globali per sezione
    const countsRes = await db.execute(sql`
      SELECT
        LOWER(COALESCE(type, category, 'news')) AS sec,
        COUNT(*)::int AS total
      FROM hn_stories
      GROUP BY LOWER(COALESCE(type, category, 'news'));
    `).catch(() => [])

    const sections = { news: 0, ask: 0, show: 0, jobs: 0 }
    for (const row of extractRows(countsRes)) {
      const k = String(row.sec || 'news')
      const count = Number(row.total || 0)
      if (k === 'ask') sections.ask += count
      else if (k === 'show') sections.show += count
      else if (k === 'jobs' || k === 'job') sections.jobs += count
      else sections.news += count
    }

    // 3. Ultime 15 storie pubbliche (compatibilita /submit)
    const recentRes = await db.execute(sql`
      SELECT
        id,
        slug,
        title,
        COALESCE(url, original_url) AS url,
        domain,
        LOWER(COALESCE(type, category, 'news')) AS type,
        COALESCE(author, hn_by, 'community') AS author,
        COALESCE(points, hn_points, 1)::int AS points,
        COALESCE(comments_count, 0)::int AS "commentsCount",
        vault_hash AS "vaultHash",
        created_at AS "createdAt"
      FROM hn_stories
      ORDER BY created_at DESC
      LIMIT 15;
    `).catch(() => [])

    const totalUserPoints = userPosts.reduce((acc, item) => acc + Number(item.points || 0), 0)
    const totalUserXp = userPosts.reduce((acc, item) => acc + Number(item.xpAwarded || 0), 0)

    return {
      success: true,
      data: userPosts,
      stories: extractRows(recentRes),
      telemetry: {
        dbLatencyMs: Math.max(1, Math.round(performance.now() - t0)),
        userStoriesCount: userPosts.length,
        userPointsTotal: totalUserPoints,
        userXpEarned: totalUserXp,
        globalFeedTotal: sections.news + sections.ask + sections.show + sections.jobs,
        sections
      }
    }
  } catch (err: any) {
    console.error('[PULSE USER STORIES ERROR]', err?.message || err)
    return {
      success: false,
      message: 'Errore nel recupero dei segnali HN.',
      data: [],
      stories: [],
      telemetry: emptyTelemetry()
    }
  }
})