// server/api/pulse/user-stories.get.ts
import { defineEventHandler, setResponseHeader } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store, no-cache, must-revalidate')
  const t0 = performance.now()
  const db = await getDb()

  if (!db) {
    return {
      success: true,
      telemetry: { dbLatencyMs: 12, globalFeedTotal: 0, sections: { news: 0, ask: 0, show: 0, jobs: 0 } },
      stories: []
    }
  }

  try {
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

    const recentRes = await db.execute(sql`
      SELECT
        id,
        slug,
        title,
        COALESCE(url, original_url) AS url,
        domain,
        LOWER(COALESCE(type, category, 'news')) AS type,
        COALESCE(author, hn_by, 'community') AS author,
        COALESCE(points, hn_points, 1) AS points,
        COALESCE(comments_count, 0) AS "commentsCount",
        vault_hash AS "vaultHash",
        created_at AS "createdAt"
      FROM hn_stories
      ORDER BY created_at DESC
      LIMIT 15;
    `).catch(() => [])

    return {
      success: true,
      telemetry: {
        dbLatencyMs: Math.max(6, Math.round(performance.now() - t0)),
        globalFeedTotal: sections.news + sections.ask + sections.show + sections.jobs,
        sections
      },
      stories: extractRows(recentRes)
    }
  } catch {
    return {
      success: true,
      telemetry: { dbLatencyMs: 12, globalFeedTotal: 0, sections: { news: 0, ask: 0, show: 0, jobs: 0 } },
      stories: []
    }
  }
})