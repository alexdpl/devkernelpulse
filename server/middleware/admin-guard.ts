// server/middleware/admin-guard.ts
import { timingSafeEqual } from 'node:crypto'
import { posix as pathPosix } from 'node:path'
import { defineEventHandler, getHeader, getRequestPath, createError, setResponseHeader } from 'h3'

function safeSecretEqual(a: string, b: string): boolean {
  if (!a || !b) return false
  const bufA = Buffer.from(a, 'utf8')
  const bufB = Buffer.from(b, 'utf8')
  if (bufA.length !== bufB.length) return false
  return timingSafeEqual(bufA, bufB)
}
import { extractDkpUserFromEvent } from '~~/server/utils/session'
import { canStaffAccessApiPath, isServerSuperAdmin } from '~~/server/utils/rbac'
import { isCanaryDecoyPath } from '~~/server/utils/canaryAof'

export default defineEventHandler(async (event) => {
  const rawPath = getRequestPath(event) || '/'
  let decodedPath = rawPath
  try {
    decodedPath = decodeURIComponent(rawPath)
  } catch {
    if (rawPath.toLowerCase().startsWith('/api/admin')) {
      throw createError({ statusCode: 400, statusMessage: 'Bad Request: Malformed path' })
    }
    return
  }
  const normalizedPath = pathPosix.normalize(decodedPath.replace(/\\/g, '/'))
  const lowerNormalized = normalizedPath.toLowerCase()
  const lowerRaw = rawPath.toLowerCase()

  if (!lowerNormalized.startsWith('/api/admin') && !lowerRaw.startsWith('/api/admin')) return
  if (rawPath.includes('..') || decodedPath.includes('..') || /(?:%2e|%2f|%5c)/i.test(rawPath) || /(?:%2e|%2f|%5c)/i.test(decodedPath)) {
    throw createError({ statusCode: 400, statusMessage: 'Bad Request: Invalid path sequence' })
  }
  if (isCanaryDecoyPath(lowerNormalized)) return

  setResponseHeader(event, 'X-DKP-Version', 'v2.8.0-PURE-SQL-NEXT')

  const config = useRuntimeConfig(event)
  const expectedSecret = (config.adminSecret || process.env.NUXT_ADMIN_SECRET || '').trim()
  const providedSecret = (getHeader(event, 'x-admin-secret') || '').trim()

  const isAutomatedRoute =
    lowerNormalized.startsWith('/api/admin/cron/')

  if (isAutomatedRoute) {
    if (expectedSecret.length >= 32 && safeSecretEqual(providedSecret, expectedSecret)) {
      event.context.adminUser = { id: 'system', role: 'superadmin', system: true }
      return
    }
    const cronUser = extractDkpUserFromEvent(event)
    if (cronUser && isServerSuperAdmin(cronUser)) {
      event.context.adminUser = cronUser
      return
    }
    throw createError({ statusCode: 401, statusMessage: 'Unauthorized Cron/Admin Execution' })
  }

  const sessionUser = extractDkpUserFromEvent(event)
  if (sessionUser && canStaffAccessApiPath(lowerNormalized, sessionUser)) {
    event.context.adminUser = sessionUser
    return
  }

  if (expectedSecret.length >= 32 && safeSecretEqual(providedSecret, expectedSecret)) {
    event.context.adminUser = { id: 'system', role: 'superadmin', system: true }
    return
  }

  throw createError({ statusCode: 403, statusMessage: 'Forbidden: Privilegi RBAC insufficienti per questa risorsa.' })
})
