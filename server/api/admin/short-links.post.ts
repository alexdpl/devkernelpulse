// server/api/admin/short-links.post.ts
import crypto from 'node:crypto'
import { defineEventHandler, readBody, getRequestHeader, createError } from 'h3'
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

export default defineEventHandler(async (event) => {
  assertAdminAccess(event)

  const body = (await readBody(event).catch(() => ({}))) || {}
  const slug = String(body.slug || '').trim().toLowerCase()
  const targetUrl = String(body.targetUrl || body.url || '').trim()
  const label = String(body.label || '').trim().slice(0, 160)
  const category = String(body.category || (targetUrl.includes('amazon.') || targetUrl.includes('amzn.') ? 'amazon_affiliate' : 'social')).trim().slice(0, 32)
  const isAffiliate = body.isAffiliate !== undefined ? Boolean(body.isAffiliate) : category.includes('affiliate')
  const isActive = body.isActive !== undefined ? Boolean(body.isActive) : true

  if (!/^[a-z0-9-_]{2,80}$/.test(slug)) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Lo slug deve contenere 2-80 caratteri (lettere minuscole, numeri, - o _).'
    })
  }

  if (!/^https?:\/\/[^\s]+$/i.test(targetUrl)) {
    throw createError({
      statusCode: 400,
      statusMessage: 'targetUrl deve iniziare con http:// o https://'
    })
  }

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
    INSERT INTO dkp_short_links (slug, target_url, category, label, is_affiliate, is_active, updated_at)
    VALUES (${slug}, ${targetUrl}, ${category}, ${label || slug}, ${isAffiliate}, ${isActive}, NOW())
    ON CONFLICT (slug) DO UPDATE SET
      target_url = EXCLUDED.target_url,
      category = EXCLUDED.category,
      label = EXCLUDED.label,
      is_affiliate = EXCLUDED.is_affiliate,
      is_active = EXCLUDED.is_active,
      updated_at = NOW()
    RETURNING id, slug, target_url AS "targetUrl", category, label, is_affiliate AS "isAffiliate", clicks_count AS "clicksCount", is_active AS "isActive";
  `)

  const row = (Array.isArray(res) ? res : (res?.rows || []))[0]

  return {
    success: true,
    shortUrl: `https://devkernelpulse.org/go/${slug}`,
    link: row
  }
})