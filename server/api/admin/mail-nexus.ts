import { defineEventHandler, readBody, setResponseHeader, createError } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { isServerSuperAdmin } from '~~/server/utils/rbac'

const ALLOWED_CAMPAIGN_KINDS = new Set(['newsletter', 'autoresponder', 'sentinel', 'digest'])
function extractRows(res: any): any[] { return Array.isArray(res) ? res : (res?.rows || []) }

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const sessionUser = event.context.adminUser || event.context.user
  if (!sessionUser || !isServerSuperAdmin(sessionUser)) {
    throw createError({ statusCode: 403, statusMessage: 'Accesso riservato al Kernel Admin.' })
  }
  const db = await getDb()
  if (!db) return { success: false, message: 'DB non disponibile' }
  if (event.method.toUpperCase() === 'POST') {
    const body = (await readBody(event).catch(() => ({}))) || {}
    const rawKind = String(body?.kind || 'newsletter').trim().toLowerCase()
    const kind = ALLOWED_CAMPAIGN_KINDS.has(rawKind) ? rawKind : 'newsletter'
    const subject = String(body?.subject || 'DKP Kernel Sentinel Digest').trim().slice(0, 250)
    const sentinelAgent = String(body?.sentinelAgent || 'sentinel_ai').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'sentinel_ai'
    const triggerEvent = String(body?.triggerEvent || 'manual_dispatch').trim().replace(/[^a-zA-Z0-9_.-]/g, '').slice(0, 128) || 'manual_dispatch'
    await db.execute(sql`INSERT INTO dkp_mail_campaigns (kind, subject, sentinel_agent, trigger_event, status, sent_count) VALUES (${kind}, ${subject}, ${sentinelAgent}, ${triggerEvent}, 'ACTIVE', 0);`)
    return { success: true, message: `Campagna ${kind} registrata per @${sentinelAgent}.` }
  }
  const existing = await db.execute(sql`SELECT id, kind, subject, sentinel_agent, trigger_event, status, sent_count, created_at FROM dkp_mail_campaigns ORDER BY created_at DESC LIMIT 30;`)
  return { success: true, data: extractRows(existing) }
})
