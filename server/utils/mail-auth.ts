// server/utils/mail-auth.ts
import crypto from 'node:crypto'
import { type H3Event, getRequestHeader, createError } from 'h3'
import { extractDkpUserFromEvent } from '~~/server/utils/session'

function timingEqual(a: string, b: string): boolean {
  if (!a || !b) return false
  const bufA = Buffer.from(a, 'utf8')
  const bufB = Buffer.from(b, 'utf8')
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

export function requireMailAdmin(event: H3Event) {
  const masterKey = String(process.env.DKP_ADMIN_MASTER_KEY || '').trim()
  const authHeader = getRequestHeader(event, 'authorization') || ''
  const apiKeyHeader = getRequestHeader(event, 'x-api-key') || ''
  const bearer = /^bearer\s+/i.test(authHeader) ? authHeader.replace(/^bearer\s+/i, '').trim() : ''

  if (masterKey.length >= 16 && (timingEqual(apiKeyHeader.trim(), masterKey) || timingEqual(bearer, masterKey))) {
    return { username: 'system-master', role: 'SUPERADMIN' }
  }

  const user = extractDkpUserFromEvent(event)
  const role = String(user?.role || '').toUpperCase()

  const isAdmin =
    Boolean(user) &&
    (
      ['ADMIN', 'SUPERADMIN', 'SUPER_ADMIN', 'KERNEL_ADMIN'].includes(role) ||
      user?.isAdmin === true ||
      user?.is_admin === true
    )

  if (!isAdmin) {
    throw createError({ statusCode: 401, statusMessage: 'Unauthorized Mail Engine Access' })
  }

  return user
}
