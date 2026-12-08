import { defineEventHandler, setResponseHeader } from 'h3'
import { sql } from 'drizzle-orm'
import { safeCount } from '~~/server/utils/pureSql'

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'X-DKP-Version', 'v2.7.0-PURE-SQL-NEXT')

  const [stories, posts, nodes, logs] = await Promise.all([
    safeCount(sql`SELECT COUNT(*)::int AS count FROM hn_stories`),
    safeCount(sql`SELECT COUNT(*)::int AS count FROM node_posts`),
    safeCount(sql`SELECT COUNT(*)::int AS count FROM nodes`),
    safeCount(sql`SELECT COUNT(*)::int AS count FROM ingestion_logs WHERE created_at > NOW() - INTERVAL '24 hours'`)
  ])

  return {
    ok: true,
    version: 'v2.7.0-PURE-SQL-NEXT',
    timestamp: new Date().toISOString(),
    tables: {
      hn_stories: stories,
      node_posts: posts,
      nodes: nodes,
      ingestion_logs_24h: logs
    }
  }
})