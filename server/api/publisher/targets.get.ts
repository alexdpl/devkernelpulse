// server/api/publisher/targets.get.ts
import { defineEventHandler } from 'h3'
import { sql } from 'drizzle-orm'
import { extractSqlRows, requirePublisherAuth } from '~~/server/utils/publisherAuth'

export default defineEventHandler(async (event) => {
  const { db } = await requirePublisherAuth(event)

  const [catRes, nodeRes] = await Promise.all([
    db.execute(sql`SELECT id, name, slug FROM blog_categories ORDER BY id ASC LIMIT 200;`),
    db.execute(sql`SELECT id, name, slug FROM nodes WHERE COALESCE(is_private, false) = false ORDER BY id ASC LIMIT 200;`)
  ])

  return {
    success: true,
    blogCategories: extractSqlRows(catRes),
    nodes: extractSqlRows(nodeRes)
  }
})