// server/middleware/auth.ts
import { timingSafeEqual } from 'node:crypto'
import { posix as pathPosix } from 'node:path'
import { defineEventHandler, getRequestPath, getHeader, createError } from 'h3'
import { extractDkpAuthFromEvent } from '~~/server/utils/session'

let warnedShortCronSecret = false

function safeSecretEqual(a: string, b: string): boolean {
  if (!a || !b) return false
  const bufA = Buffer.from(a, 'utf8')
  const bufB = Buffer.from(b, 'utf8')
  if (bufA.length !== bufB.length) return false
  return timingSafeEqual(bufA, bufB)
}

export default defineEventHandler((event) => {
  // Popola sempre event.context.user e la sorgente verificata (bearer | header | cookie)
  const auth = extractDkpAuthFromEvent(event)
  const sessionUser = auth?.user || null
  if (auth) {
    event.context.user = auth.user
    event.context.authSource = auth.source
  }

  const rawPath = getRequestPath(event) || '/'
  let decodedPath = rawPath
  try {
    decodedPath = decodeURIComponent(rawPath)
  } catch {
    if (rawPath.toLowerCase().startsWith('/api/')) {
      throw createError({ statusCode: 400, statusMessage: 'Bad Request: Malformed path' })
    }
    return
  }
  const normalizedPath = pathPosix.normalize(decodedPath.replace(/\\/g, '/'))
  const path = normalizedPath.toLowerCase()
  const lowerRaw = rawPath.toLowerCase()

  if (!path.startsWith('/api/') && !lowerRaw.startsWith('/api/')) {
    return
  }

  if (rawPath.includes('..') || decodedPath.includes('..') || /(?:%2e|%2f|%5c)/i.test(rawPath) || /(?:%2e|%2f|%5c)/i.test(decodedPath)) {
    throw createError({ statusCode: 400, statusMessage: 'Bad Request: Invalid path sequence' })
  }

  // 2. Rotte gestite da sessione utente, OAuth, Admin Auth, AI Gateway (/api/v1, /api/ai) o pubbliche
  const selfAuthenticatedPrefixes = [
    '/api/auth/',
    '/api/nodes/',
    '/api/admin/',
    '/api/sentinel/',
    '/api/user/',
    '/api/ai/',
    '/api/v1/',
    '/api/public/',
    '/api/blog/',
    '/api/publisher/',
    '/api/mail/',
    '/api/newsletter/',
    '/api/vault/',
    '/api/shop/',
    '/api/checkout/',
    '/api/webhooks/'
  ]

  if (selfAuthenticatedPrefixes.some(prefix => path === prefix || path.startsWith(prefix))) {
    return
  }

  // 3. Rotte Cron (/api/cron/*) - Autenticazione tramite CRON_SECRET
  if (path.startsWith('/api/cron/')) {
    const cronSecret = String(process.env.CRON_SECRET || '').trim()
    const authHeader = getHeader(event, 'authorization') || ''
    const customHeader = getHeader(event, 'x-cron-secret') || ''
    const tokenProvided = customHeader.trim() || authHeader.replace(/^Bearer\s+/i, '').trim()

    if (cronSecret && cronSecret.length < 32 && !warnedShortCronSecret) {
      warnedShortCronSecret = true
      console.warn('[auth] CRON_SECRET inferiore a 32 caratteri: ruotalo su Cloud Run.')
    }
    if (!cronSecret || !safeSecretEqual(tokenProvided, cronSecret)) {
      throw createError({
        statusCode: 401,
        statusMessage: 'Non Autorizzato: CRON_SECRET errato o mancante.'
      })
    }
    return
  }

  // 4. Eventuali altre rotte legacy protette da API_KEY statica (bypassate se utente loggato)
  if (sessionUser) return

  const rawApiKey = getHeader(event, 'x-api-key') || ''
  const apiKey = String(Array.isArray(rawApiKey) ? (rawApiKey[0] ?? '') : (rawApiKey ?? '')).trim()
  const validApiKey = String(process.env.API_KEY || '').trim()

  if (validApiKey && !safeSecretEqual(apiKey, validApiKey)) {
    throw createError({
      statusCode: 401,
      statusMessage: 'API Key non valida o revocata.'
    })
  }
})