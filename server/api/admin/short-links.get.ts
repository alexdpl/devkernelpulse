// server/api/admin/short-links.get.ts
import crypto from 'node:crypto'
import { defineEventHandler, getRequestHeader, createError } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { extractDkpUserFromEvent } from '~~/server/utils/session'

function timingEqual(a: string, b: string): boolean {
  if (!a || !b) return false
  const bufA = Buffer.from(a, 'utf8')
  const bufB = Buffer.from(b, 'utf8')
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

function assertAdminAccess(event: any) {
  const masterKey = String(process.env.DKP_ADMIN_MASTER_KEY || '').trim()
  const authHeader = getRequestHeader(event, 'authorization') || ''
  const apiKeyHeader = getRequestHeader(event, 'x-api-key') || ''
  const bearer = /^bearer\s+/i.test(authHeader) ? authHeader.replace(/^bearer\s+/i, '').trim() : ''

  if (masterKey.length >= 16 && (timingEqual(apiKeyHeader.trim(), masterKey) || timingEqual(bearer, masterKey))) {
    return
  }

  const user = extractDkpUserFromEvent(event)
  const role = String(user?.role || '').toUpperCase()
  const isAdmin =
    Boolean(user) &&
    (['ADMIN', 'SUPERADMIN', 'SUPER_ADMIN', 'KERNEL_ADMIN'].includes(role) ||
      user?.isAdmin === true)

  if (!isAdmin) {
    throw createError({ statusCode: 401, statusMessage: 'Accesso riservato agli amministratori DKP.' })
  }
}

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

export default defineEventHandler(async (event) => {
  assertAdminAccess(event)

  const db = await getDb()
  if (!db) {
    throw createError({ statusCode: 500, statusMessage: 'Database Neon non disponibile.' })
  }

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS dkp_short_links (
      id SERIAL PRIMARY KEY,
      slug VARCHAR(80) UNIQUE NOT NULL,
      target_url TEXT NOT NULL,
      category VARCHAR(32) NOT NULL DEFAULT 'social',
      label VARCHAR(160),
      is_affiliate BOOLEAN NOT NULL DEFAULT FALSE,
      clicks_count INT NOT NULL DEFAULT 0,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `)

  const res: any = await db.execute(sql`
    SELECT
      id,
      slug,
      target_url AS "targetUrl",
      category,
      label,
      is_affiliate AS "isAffiliate",
      clicks_count AS "clicksCount",
      is_active AS "isActive",
      updated_at AS "updatedAt"
    FROM dkp_short_links
    ORDER BY clicks_count DESC, id DESC;
  `)

  // Carica gli ultimi 30 articoli del Blog e gli ultimi 30 thread del Forum per il selettore rapido
  let blogPosts: Array<{ slug: string; title: string; url: string }> = []
  let forumThreads: Array<{ id: number; title: string; url: string }> = []

  try {
    const schemaRes: any = await db.execute(sql`
      SELECT table_name, array_agg(column_name::text) AS cols
      FROM information_schema.columns
      WHERE table_schema = 'public'
      GROUP BY table_name;
    `)
    const tables = extractRows(schemaRes)

    const blogTable = tables.find(
      (t: any) =>
        ['blog_posts', 'articles', 'posts'].includes(String(t.table_name)) &&
        Array.isArray(t.cols) &&
        t.cols.includes('slug') &&
        t.cols.includes('title')
    )
    if (blogTable) {
      const bRes: any = await db.execute(
        sql.raw(`SELECT slug, title FROM "${blogTable.table_name}" WHERE slug IS NOT NULL ORDER BY id DESC LIMIT 30;`)
      )
      blogPosts = extractRows(bRes).map((r: any) => ({
        slug: String(r.slug),
        title: String(r.title || r.slug),
        url: `https://devkernelpulse.org/blog/${r.slug}`
      }))
    }

    const threadTable = tables.find(
      (t: any) =>
        ['node_threads', 'forum_threads', 'threads'].includes(String(t.table_name)) &&
        Array.isArray(t.cols) &&
        t.cols.includes('id') &&
        t.cols.includes('title')
    )
    if (threadTable) {
      const tRes: any = await db.execute(
        sql.raw(`SELECT id, title FROM "${threadTable.table_name}" ORDER BY id DESC LIMIT 30;`)
      )
      forumThreads = extractRows(tRes).map((r: any) => ({
        id: Number(r.id),
        title: String(r.title || `Thread #${r.id}`),
        url: `https://devkernelpulse.org/nodes/thread/${r.id}`
      }))
    }
  } catch {}

  const links = extractRows(res)
  return {
    success: true,
    total: links.length,
    links,
    blogPosts,
    forumThreads
  }
})