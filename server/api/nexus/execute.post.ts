// server/api/nexus/execute.post.ts
import { defineEventHandler, readBody, createError, getHeader } from 'h3'
import { request as httpRequest } from 'node:http'
import { request as httpsRequest } from 'node:https'
import type { LookupAddress } from 'node:dns'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { extractDkpUserFromEvent } from '~~/server/utils/session'
import { verifyDkpApiKey } from '~~/server/utils/verifyDkpApiKey'
import { createPinnedLookup, filterNexusRequestHeaders, redactNexusRequestHeaders, resolvePublicInternetAddress } from '~~/server/utils/nexusSsrfGuard'
import {
  ensureDkpNexusSchema,
  runSentinelApiInspection,
  buildSmartOpenApiSpec,
  computeAutoHealingSuggestion
} from '~~/server/utils/dkpNexus'

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

export default defineEventHandler(async (event) => {
  const sessionUser = extractDkpUserFromEvent(event)
  const db = await getDb()
  let userId = sessionUser?.id || 0

  if (!sessionUser) {
    const authorization = getHeader(event, 'authorization') || ''
    const bearerKey = /^Bearer\s+(.+)$/i.exec(authorization)?.[1]?.trim() || ''
    const apiKey = (getHeader(event, 'x-api-key') || bearerKey).trim()
    const verifiedKey = db ? await verifyDkpApiKey(db, apiKey) : null
    if (!verifiedKey) {
      throw createError({ statusCode: 401, statusMessage: 'Autenticazione richiesta.' })
    }
    userId = verifiedKey.userId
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
    throw createError({ statusCode: 403, statusMessage: 'La destinazione non è un host pubblico consentito.' })
  }

  const allowedMethods = new Set(['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'])
  if (!allowedMethods.has(method)) {
    throw createError({ statusCode: 400, statusMessage: 'Metodo HTTP non supportato.' })
  }

  if (db) {
    await ensureDkpNexusSchema(db)
  }

  // 1. Sentinel Pre-Flight Security Inspection
  const sentinel = runSentinelApiInspection({
    method,
    url: rawUrl,
    headers: filterNexusRequestHeaders(headersInput),
    body: requestBody,
  })

  if (sentinel.blocked) {
    if (db) {
      await db.execute(sql`
        INSERT INTO nexus_request_history
          (user_id, method, url, request_headers_json, request_body, response_status, response_body, latency_ms, sentinel_score, sentinel_blocked, findings_json)
        VALUES
          (${userId}, ${method}, ${rawUrl}, ${JSON.stringify(redactNexusRequestHeaders(filterNexusRequestHeaders(headersInput)))}, ${requestBody}, 403, 'BLOCKED_BY_SENTINEL', 0, ${sentinel.riskScore}, TRUE, ${JSON.stringify(sentinel.findings)});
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
            message: 'Richiesta bloccata preventivamente dal Sentinel Network©.',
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

  // 2. Esecuzione Proxy Server-Side (Zero CORS) + Misurazione Latenza
  const cleanHeaders: Record<string, string> = {
    'User-Agent': 'DKP-Nexus-Explorer/2.6.5-PURE-SQL',
    ...filterNexusRequestHeaders(headersInput)
  }
  if (['POST', 'PUT', 'PATCH'].includes(method) && requestBody && !cleanHeaders['Content-Type'] && !cleanHeaders['content-type']) {
    cleanHeaders['Content-Type'] = 'application/json'
  }

  const t0 = performance.now()
  let responseStatus = 502
  let responseStatusText = 'Bad Gateway'
  let responseHeaders: Record<string, string> = {}
  let responseBodyText = ''

  try {
    const fetchRes = await new Promise<{ statusCode: number; statusMessage?: string; headers: Record<string, string | string[] | undefined>; body: string }>((resolve, reject) => {
      const request = (targetUrl.protocol === 'https:' ? httpsRequest : httpRequest)(targetUrl, {
        method,
        headers: cleanHeaders,
        lookup: createPinnedLookup(targetAddress)
      }, async (response) => {
        try {
          const chunks: Buffer[] = []
          for await (const chunk of response) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
          resolve({
            statusCode: response.statusCode || 502,
            statusMessage: response.statusMessage,
            headers: response.headers,
            body: Buffer.concat(chunks).toString('utf8')
          })
        } catch (error) {
          reject(error)
        }
      })
      request.setTimeout(15000, () => request.destroy(new Error('Upstream request timed out')))
      request.on('error', reject)
      request.end(['GET', 'HEAD'].includes(method) ? undefined : requestBody || undefined)
    })

    responseStatus = fetchRes.statusCode
    responseStatusText = fetchRes.statusMessage || 'OK'
    for (const [key, value] of Object.entries(fetchRes.headers)) {
      if (value !== undefined) responseHeaders[key] = Array.isArray(value) ? value.join(', ') : value
    }

    const rawText = fetchRes.body
    try {
      const parsed = JSON.parse(rawText)
      responseBodyText = JSON.stringify(parsed, null, 2)
    } catch {
      responseBodyText = rawText
    }
  } catch (err: any) {
    responseStatus = 504
    responseStatusText = 'Gateway Timeout / Network Error'
    responseBodyText = JSON.stringify(
      {
        error: 'NEXUS_UPSTREAM_UNREACHABLE',
        message: err?.message || 'Impossibile raggiungere l’endpoint remoto.'
      },
      null,
      2
    )
  }

  const latencyMs = Math.max(1, Math.round(performance.now() - t0))

  // 3. Controllo storico per Auto-Healing & Persistenza su Neon Pure SQL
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
        (${userId}, ${method}, ${rawUrl}, ${JSON.stringify(redactNexusRequestHeaders(cleanHeaders))}, ${requestBody}, ${responseStatus}, ${responseBodyText.slice(0, 30000)}, ${latencyMs}, ${sentinel.riskScore}, FALSE, ${JSON.stringify(sentinel.findings)});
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