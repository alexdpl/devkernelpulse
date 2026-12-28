// server/middleware/sentinelAI.ts
import { getTrustedHostname } from '~~/server/utils/trustedHost'
import { defineEventHandler, getHeader, setResponseHeader, getRequestURL, getMethod, createError } from 'h3'

// Helper ultra-sicuro per settare header nativi Node.js senza conflitti di versione h3
function setSafeHeader(event: any, name: string, value: string) {
  if (event.node?.res?.setHeader) {
    event.node.res.setHeader(name, value)
  } else {
    try {
      setResponseHeader(event, name, value)
    } catch {}
  }
}

function getSafeHeader(event: any, name: string): string {
  const lowerName = name.toLowerCase()

  try {
    const h = getHeader(event, name)
    if (h) return h
  } catch {}

  const nodeHeaders = event.node?.req?.headers
  if (nodeHeaders) {
    const val = nodeHeaders[lowerName]
    if (Array.isArray(val)) return val[0] || ''
    if (typeof val === 'string') return val
  }

  if (event.req?.headers?.get && typeof event.req.headers.get === 'function') {
    return event.req.headers.get(lowerName) || ''
  }

  return ''
}

export default defineEventHandler(async (event) => {
  const method = getMethod(event)
  const url = getRequestURL(event)

  const host = getTrustedHostname(event) || ''

  const isApiSubdomain = host === 'api.devkernelpulse.org'
  const isMailSubdomain = host === 'mail.devkernelpulse.org'

  // -------------------------------------------------------------
  // 🌐 1. CONFIGURAZIONE CORS UNIVERSALE & REGION HEADERS
  // -------------------------------------------------------------
  setSafeHeader(event, 'X-Cloud-Region', 'europe-west4')
  setSafeHeader(event, 'X-Sentinel-Protection', 'ACTIVE')

  const origin = getSafeHeader(event, 'origin').trim()
  const isProd = process.env.NODE_ENV === 'production'
  const allowedOrigins = new Set([
    'https://devkernelpulse.org',
    'https://www.devkernelpulse.org',
    'https://api.devkernelpulse.org',
    'https://mail.devkernelpulse.org',
    ...(isProd ? [] : ['http://localhost:3000'])
  ])

  let isAllowedOrigin = false
  if (origin) {
    setSafeHeader(event, 'Vary', 'Origin')
    if (allowedOrigins.has(origin)) {
      isAllowedOrigin = true
    } else {
      try {
        const parsedOrigin = new URL(origin)
        isAllowedOrigin =
          origin === parsedOrigin.origin &&
          parsedOrigin.protocol === 'https:' &&
          !parsedOrigin.username &&
          !parsedOrigin.password &&
          !parsedOrigin.port &&
          /^[a-z0-9-]+(\.[a-z0-9-]+)*\.devkernelpulse\.org$/i.test(parsedOrigin.hostname)
      } catch {
        isAllowedOrigin = false
      }
    }
  }

  if (isAllowedOrigin) {
    setSafeHeader(event, 'Access-Control-Allow-Origin', origin)
    setSafeHeader(event, 'Access-Control-Allow-Credentials', 'true')
    setSafeHeader(event, 'Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, PATCH, OPTIONS')
    setSafeHeader(event, 'Access-Control-Allow-Headers', 'Content-Type, Authorization, X-API-Key, X-Requested-With')
  }

  if (method === 'OPTIONS') {
    if (event.node?.res) {
      event.node.res.statusCode = 204
      event.node.res.end()
    }
    return
  }

  let path = event.path || event.node?.req?.url || ''

  try {
    // -------------------------------------------------------------
    // 🤖 2. ROUTING & API SENTINEL AI v2.8.0-PURE-SQL-NEXT
    // -------------------------------------------------------------
    if (isApiSubdomain) {
      setSafeHeader(event, 'X-Sentinel-AI', 'API-Guard-Active')
      setSafeHeader(event, 'X-DKP-Version', 'v2.8.0-PURE-SQL-NEXT')

      if (path === '/' || path === '') {
        if (event.node?.req) event.node.req.url = '/api-console'
        return
      }

      if (
        path.startsWith('/_nuxt') ||
        path.startsWith('/api/_') ||
        path.startsWith('/favicon') ||
        path === '/api-console'
      ) {
        return
      }

      if (!path.startsWith('/api/')) {
        const rewrittenPath = `/api${path.startsWith('/') ? '' : '/'}${path}`
        if (event.node?.req) event.node.req.url = rewrittenPath
        path = rewrittenPath
      }

      let decodedCheck = path.split('?')[0] || '/'
      try { decodedCheck = decodeURIComponent(decodedCheck) } catch {}
      const normalizedCheck = new URL(
        decodedCheck.replace(/\\+/g, '/').replace(/\/+/g, '/'),
        'http://localhost'
      ).pathname.toLowerCase()

      if (normalizedCheck.startsWith('/api/admin/') || normalizedCheck.startsWith('/api/public/')) {
        return
      }

      const rawApiKey = getSafeHeader(event, 'x-api-key') || getSafeHeader(event, 'authorization')
      const apiKey = rawApiKey.replace(/^Bearer\s+/i, '').trim()

      if (!apiKey) {
        throw createError({
          statusCode: 401,
          statusMessage: 'Unauthorized',
          message: 'API Sentinel AI: Accesso negato. Header "x-api-key" obbligatorio per il sottodominio API.'
        })
      }
    }

    // -------------------------------------------------------------
    // 📧 3. ROUTING MAIL SUBDOMAIN
    // -------------------------------------------------------------
    if (isMailSubdomain) {
      setSafeHeader(event, 'X-Nexus-Mail-Sentinel', 'Active-Delivery-Engine')
      setSafeHeader(event, 'X-DKP-Version', 'v2.8.0-PURE-SQL-NEXT')

      if (path === '/' || path === '') {
        if (event.node?.req) event.node.req.url = '/mail'
      }
    }

  } catch (error: any) {
    if (error.statusCode) {
      throw error
    }
    console.error('[sentinelAI] Errore critico middleware:', error)
    if (isApiSubdomain) {
      throw createError({
        statusCode: 500,
        statusMessage: 'Internal Server Error',
        message: 'API Sentinel AI: errore interno di verifica.'
      })
    }
  }
})