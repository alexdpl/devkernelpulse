// server/api/nexus/execute.post.ts
import { defineEventHandler, readBody, createError } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { extractDkpUserFromEvent } from '~~/server/utils/session'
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

  // __dkpNexusAuthForward: inoltra gli header di sessione del browser verso le API DKP interne
  const __dkpCallerAuthHeaders: Record<string, string> = {}
  const __inCookie = getHeader(event, 'cookie')
  const __inAuth = getHeader(event, 'authorization')
  const __inToken = getHeader(event, 'x-dkp-token')
  const __inUser = getHeader(event, 'x-dkp-user')
  if (__inCookie) __dkpCallerAuthHeaders['cookie'] = String(__inCookie)
  if (__inAuth) __dkpCallerAuthHeaders['authorization'] = String(__inAuth)
  if (__inToken) __dkpCallerAuthHeaders['x-dkp-token'] = String(__inToken)
  if (__inUser) __dkpCallerAuthHeaders['x-dkp-user'] = String(__inUser)

  const forwardedCookie = getHeader(event, 'cookie') || '';
  const forwardedAuth = getHeader(event, 'authorization') || '';
  const body = await readBody(event)
  const method = String(body?.method || 'GET').toUpperCase()
  const rawUrl = String(body?.url || '').trim()
  const headersInput: Record<string, string> = body?.headers && typeof body.headers === 'object' ? body.headers : {}
  const requestBody = body?.body !== undefined && body?.body !== null ? String(body.body) : ''
  const blockOnHighRisk = body?.blockOnHighRisk !== false

  if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) {
    throw createError({ statusCode: 400, statusMessage: 'Inserisci un URL valido (http:// o https://).' })
  }

  const db = await getDb()
  const sessionUser = extractDkpUserFromEvent(event)
  const userId = Number(sessionUser?.id || 1)

  if (db) {
    await ensureDkpNexusSchema(db)
  }

  // 1. Sentinel Pre-Flight Security Inspection
  const sentinel = runSentinelApiInspection({
    method,
    url: rawUrl,
    headers: { ...__dkpCallerAuthHeaders, ...(headersInput || {}) },
    body: requestBody,
    blockOnHighRisk
  })

  if (sentinel.blocked) {
    if (db) {
      await db.execute(sql`
        INSERT INTO nexus_request_history
          (user_id, method, url, request_headers_json, request_body, response_status, response_body, latency_ms, sentinel_score, sentinel_blocked, findings_json)
        VALUES
          (${userId}, ${method}, ${rawUrl}, ${JSON.stringify(headersInput)}, ${requestBody}, 403, 'BLOCKED_BY_SENTINEL', 0, ${sentinel.riskScore}, TRUE, ${JSON.stringify(sentinel.findings)});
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
        headers: {
        ...(forwardedCookie ? { cookie: forwardedCookie } : {}),
        ...(forwardedAuth ? { authorization: forwardedAuth } : {}), 'x-dkp-sentinel': 'BLOCKED' },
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
    ...headersInput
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
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 15000)

    const fetchRes = await fetch(rawUrl, {
      method,
      headers: { ...__dkpCallerAuthHeaders, ...(cleanHeaders || {}) },
      body: ['GET', 'HEAD'].includes(method) ? undefined : requestBody || undefined,
      signal: controller.signal
    })
    clearTimeout(timeout)

    responseStatus = fetchRes.status
    responseStatusText = fetchRes.statusText || 'OK'
    fetchRes.headers.forEach((val, key) => {
      responseHeaders[key] = val
    })

    const rawText = await fetchRes.text()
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
        (${userId}, ${method}, ${rawUrl}, ${JSON.stringify(cleanHeaders)}, ${requestBody}, ${responseStatus}, ${responseBodyText.slice(0, 30000)}, ${latencyMs}, ${sentinel.riskScore}, FALSE, ${JSON.stringify(sentinel.findings)});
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
      headers: { ...__dkpCallerAuthHeaders, ...(responseHeaders || {}) },
      body: responseBodyText
    },
    openApiSpec,
    autoHealing
  }
})