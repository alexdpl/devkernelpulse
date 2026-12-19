// server/api/nexus/execute.post.ts
import { defineEventHandler, readBody, createError, getHeader } from 'h3'
import { request as httpRequest } from 'node:http'
import { request as httpsRequest } from 'node:https'
import type { LookupAddress } from 'node:dns'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { extractDkpUserFromEvent } from '~~/server/utils/session'
import { verifyDkpApiKey } from '~~/server/utils/verifyDkpApiKey'
import {
  createPinnedLookup,
  filterNexusRequestHeaders,
  redactNexusRequestHeaders,
  resolvePublicInternetAddress
} from '~~/server/utils/nexusSsrfGuard'
import {
  ensureDkpNexusSchema,
  runSentinelApiInspection,
  buildSmartOpenApiSpec,
  computeAutoHealingSuggestion
} from '~~/server/utils/dkpNexus'

const MAX_RESPONSE_BYTES = 2 * 1024 * 1024
const REQUEST_TIMEOUT_MS = 15000

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

export default defineEventHandler(async (event) => {
  const sessionUser = extractDkpUserFromEvent(event)
  const db = await getDb()
  let userId = Number(sessionUser?.id || 0)

  if (!sessionUser) {
    const authorization = getHeader(event, 'authorization') || ''
    const bearerKey = /^Bearer\s+(.+)$/i.exec(authorization)?.[1]?.trim() || ''
    const apiKey = (getHeader(event, 'x-api-key') || bearerKey).trim()
    const verifiedKey = db && apiKey ? await verifyDkpApiKey(db, apiKey) : null
    if (!verifiedKey) {
      throw createError({ statusCode: 401, statusMessage: 'Autenticazione richiesta.' })
    }
    userId = Number(verifiedKey.userId || 0)
  }

  const body = await readBody(event)
  const method = String(body?.method || 'GET').toUpperCase()
  const rawUrl = String(body?.url || '').trim()
  const headersInput: Record<string, unknown> =
    body?.headers && typeof body.headers === 'object' && !Array.isArray(body.headers) ? body.headers : {}
  const requestBody = body?.body !== undefined && body?.body !== null ? String(body.body) : ''

  let targetUrl: URL
  try {
    targetUrl = new URL(rawUrl)
  } catch {
    throw createError({ statusCode: 400, statusMessage: 'Inserisci un URL valido (http:// o https://).' })
  }
  if (!['http:', 'https:'].includes(targetUrl.protocol) || targetUrl.username || targetUrl.password) {
    throw createError({ statusCode: 400, statusMessage: 'Inserisci un URL valido (http:// o https://).' })
  }

  let targetAddress: LookupAddress
  try {
    targetAddress = await resolvePublicInternetAddress(targetUrl.hostname)
  } catch {
    throw createError({ statusCode: 403, statusMessage: 'La destinazione non \u00e8 un host pubblico consentito.' })
  }

  const allowedMethods = new Set(['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'])
  if (!allowedMethods.has(method)) {
    throw createError({ statusCode: 400, statusMessage: 'Metodo HTTP non supportato.' })
  }

  const safeUserHeaders = filterNexusRequestHeaders(headersInput)
  const redactedHeadersJson = JSON.stringify(redactNexusRequestHeaders(safeUserHeaders))

  if (db) {
    await ensureDkpNexusSchema(db)
  }

  // 1. Sentinel Pre-Flight Security Inspection (non disattivabile dal client)
  const sentinel = runSentinelApiInspection({
    method,
    url: rawUrl,
    headers: safeUserHeaders,
    body: requestBody
  })

  if (sentinel.blocked) {
    if (db) {
      await db.execute(sql`
        INSERT INTO nexus_request_history
          (user_id, method, url, request_headers_json, request_body, response_status, response_body, latency_ms, sentinel_score, sentinel_blocked, findings_json)
        VALUES
          (${userId}, ${method}, ${rawUrl}, ${redactedHeadersJson}, ${requestBody}, 403, 'BLOCKED_BY_SENTINEL', 0, ${sentinel.riskScore}, TRUE, ${JSON.stringify(sentinel.findings)});
      `).catch(() => null)
    }

    return {
      success: false,
      blockedBySentinel: true,
      sentinel,
      response: {
        status: 403,
        statusText: 'Blocked by DKP Sentinel Network',
        latencyMs: 0,
        headers: { 'x-dkp-sentinel': 'BLOCKED' },
        body: JSON.stringify(
          {
            error: 'SENTINEL_SECURITY_BLOCK',
            message: 'Richiesta bloccata preventivamente dal Sentinel Network\u00ae.',
            riskScore: sentinel.riskScore,
            findings: sentinel.findings
          },
          null,
          2
        )
      },
      openApiSpec: null,
      autoHealing: null
    }
  }

  // 2. Esecuzione Proxy Server-Side (IP pinned, zero redirect automatici, cap 2MB, timeout assoluto 15s)
  const cleanHeaders: Record<string, string> = {
    'User-Agent': 'DKP-Nexus-Explorer/2.8.0-PURE-SQL',
    ...safeUserHeaders
  }
  if (['POST', 'PUT', 'PATCH'].includes(method) && requestBody && !cleanHeaders['Content-Type'] && !cleanHeaders['content-type']) {
    cleanHeaders['Content-Type'] = 'application/json'
  }
  const redactedCleanHeadersJson = JSON.stringify(redactNexusRequestHeaders(cleanHeaders))

  const t0 = performance.now()
  let responseStatus = 502
  let responseStatusText = 'Bad Gateway'
  let responseHeaders: Record<string, string> = {}
  let responseBodyText = ''

  try {
    const fetchRes = await new Promise<{
      statusCode: number
      statusMessage?: string
      headers: Record<string, string | string[] | undefined>
      body: string
      truncated: boolean
    }>((resolve, reject) => {
      let settled = false
      const request = (targetUrl.protocol === 'https:' ? httpsRequest : httpRequest)(
        targetUrl,
        {
          method,
          headers: cleanHeaders,
          lookup: createPinnedLookup(targetAddress)
        },
        (response) => {
          const chunks: Buffer[] = []
          let totalBytes = 0
          let truncated = false

          const finish = () => {
            if (settled) return
            settled = true
            clearTimeout(totalTimer)
            resolve({
              statusCode: response.statusCode || 502,
              statusMessage: response.statusMessage,
              headers: response.headers,
              body: Buffer.concat(chunks).toString('utf8'),
              truncated
            })
          }

          response.on('data', (chunk: Buffer | string) => {
            if (settled) return
            const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
            const remaining = MAX_RESPONSE_BYTES - totalBytes
            if (remaining <= 0) {
              truncated = true
              response.destroy()
              request.destroy()
              finish()
              return
            }
            if (buf.length >= remaining) {
              chunks.push(buf.subarray(0, remaining))
              totalBytes += remaining
              truncated = buf.length > remaining
              if (truncated) {
                response.destroy()
                request.destroy()
                finish()
              }
            } else {
              chunks.push(buf)
              totalBytes += buf.length
            }
          })

          response.on('end', finish)
          response.on('error', (err) => {
            if (settled) return
            settled = true
            clearTimeout(totalTimer)
            reject(err)
          })
        }
      )

      const totalTimer = setTimeout(() => {
        if (settled) return
        settled = true
        request.destroy(new Error('Upstream request timed out'))
        reject(new Error('Upstream request timed out'))
      }, REQUEST_TIMEOUT_MS)

      request.on('error', (err) => {
        if (settled) return
        settled = true
        clearTimeout(totalTimer)
        reject(err)
      })

      request.end(['GET', 'HEAD'].includes(method) ? undefined : requestBody || undefined)
    })

    responseStatus = fetchRes.statusCode
    responseStatusText = fetchRes.statusMessage || 'OK'
    for (const [key, value] of Object.entries(fetchRes.headers)) {
      if (value !== undefined) responseHeaders[key] = Array.isArray(value) ? value.join(', ') : value
    }
    if (fetchRes.truncated) {
      responseHeaders['x-dkp-truncated'] = 'true'
    }

    const rawText = fetchRes.body
    try {
      const parsed = JSON.parse(rawText)
      responseBodyText = JSON.stringify(parsed, null, 2)
    } catch {
      responseBodyText = fetchRes.truncated ? `${rawText}\n\n[DKP: risposta troncata a 2 MB]` : rawText
    }
  } catch (err: any) {
    responseStatus = 504
    responseStatusText = 'Gateway Timeout / Network Error'
    responseBodyText = JSON.stringify(
      {
        error: 'NEXUS_UPSTREAM_UNREACHABLE',
        message: err?.message || 'Impossibile raggiungere l\u2019endpoint remoto.'
      },
      null,
      2
    )
  }

  const latencyMs = Math.max(1, Math.round(performance.now() - t0))

  // 3. Controllo storico per Auto-Healing & Persistenza su Neon Pure SQL (header redatti)
  let previousSuccessBody: string | null = null
  if (db) {
    try {
      const prevRes = await db.execute(sql`
        SELECT request_body
        FROM nexus_request_history
        WHERE user_id = ${userId} AND method = ${method} AND url = ${rawUrl} AND response_status >= 200 AND response_status < 300
        ORDER BY id DESC
        LIMIT 1;
      `)
      previousSuccessBody = extractRows(prevRes)[0]?.request_body || null
    } catch {}

    await db.execute(sql`
      INSERT INTO nexus_request_history
        (user_id, method, url, request_headers_json, request_body, response_status, response_body, latency_ms, sentinel_score, sentinel_blocked, findings_json)
      VALUES
        (${userId}, ${method}, ${rawUrl}, ${redactedCleanHeadersJson}, ${requestBody}, ${responseStatus}, ${responseBodyText.slice(0, 30000)}, ${latencyMs}, ${sentinel.riskScore}, FALSE, ${JSON.stringify(sentinel.findings)});
    `).catch(() => null)
  }

  // 4. Smart OpenAPI 3.1 (BEMYAGENT.md) & Auto-Healing Diff
  const openApiSpec = buildSmartOpenApiSpec({
    method,
    url: rawUrl,
    requestBody,
    responseStatus,
    responseBody: responseBodyText
  })

  const autoHealing = computeAutoHealingSuggestion({
    method,
    url: rawUrl,
    requestBody,
    responseStatus,
    responseBody: responseBodyText,
    previousSuccessBody
  })

  return {
    success: responseStatus >= 200 && responseStatus < 300,
    blockedBySentinel: false,
    sentinel,
    response: {
      status: responseStatus,
      statusText: responseStatusText,
      latencyMs,
      headers: responseHeaders,
      body: responseBodyText
    },
    openApiSpec,
    autoHealing
  }
})
