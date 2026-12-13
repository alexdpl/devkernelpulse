// server/utils/cronAuth.ts
import { type H3Event, getHeader, createError } from 'h3'
import { sql } from 'drizzle-orm'
import { timingSafeEqual } from 'node:crypto'
import { extractDkpUserFromEvent } from './session'
import { verifyDkpApiKey } from './verifyDkpApiKey'

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

function safeStringEqual(a: string, b: string): boolean {
  if (!a || !b) return false
  const bufA = Buffer.from(a, 'utf8')
  const bufB = Buffer.from(b, 'utf8')
  if (bufA.length !== bufB.length) return false
  return timingSafeEqual(bufA, bufB)
}

export async function verifyAdminOrCronAuth(event: H3Event, db: any) {
  if (event.context?.isAdmin) return true

  const preVerified = event.context?.apiKey
  if (
    preVerified &&
    (preVerified.source === 'dkp_api_keys' ||
      ['ADMIN', 'ENTERPRISE'].includes(String(preVerified.role || '').toUpperCase()))
  ) {
    return true
  }

  const authHeader = getHeader(event, 'authorization') || ''
  const xCronSecret = getHeader(event, 'x-cron-secret') || ''
  const xApiKey = getHeader(event, 'x-api-key') || ''
  const bearerToken = authHeader.replace(/^Bearer\s+/i, '').trim()
  const token = bearerToken || xCronSecret.trim() || xApiKey.trim()

  const systemSecrets = [
    process.env.CRON_SECRET,
    process.env.NUXT_CRON_SECRET,
    process.env.DKP_MASTER_KEY
  ]
    .map((s) => String(s || '').trim())
    .filter(Boolean)

  if (token) {
    if (systemSecrets.some((sec) => safeStringEqual(token, sec))) {
      return true
    }

    if (/^dkp_live_/i.test(token) && db) {
      const matched = await verifyDkpApiKey(db, token, true)
      if (
        matched &&
        (matched.source === 'dkp_api_keys' ||
          ['ADMIN', 'ENTERPRISE'].includes(String(matched.role || '').toUpperCase()))
      ) {
        return true
      }
    }
  }

  const sessionUser = extractDkpUserFromEvent(event)
  if (sessionUser?.id && Number(sessionUser.id) > 0 && db) {
    const userRes = await db.execute(sql`
      SELECT id, role
      FROM users
      WHERE id = ${Number(sessionUser.id)}
      LIMIT 1;
    `).catch(() => [])

    const dbUser = extractRows(userRes)[0]
    if (dbUser && String(dbUser.role || '').toUpperCase() === 'ADMIN') {
      return true
    }
  }

  throw createError({
    statusCode: 401,
    statusMessage: 'Autenticazione amministrativa o API Key non valida.'
  })
}