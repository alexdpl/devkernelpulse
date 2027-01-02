// server/api/mcp.post.ts
import {
  defineEventHandler,
  readBody,
  getHeader,
  setResponseHeader,
  setResponseHeaders,
  setResponseStatus,
  sendNoContent,
  createError
} from 'h3'
import { sql } from 'drizzle-orm'
import { z } from 'zod'
import { getDb } from '~~/server/utils/db'
import { getTrustedClientIp } from '~~/server/utils/clientIp'
import {
  consumeDkpApiKeyQuotaAtomic,
  verifyDkpApiKey
} from '~~/server/utils/verifyDkpApiKey'
import {
  executeSentinelScanCore,
  SENTINEL_MAX_CODE_BYTES
} from '~~/server/utils/sentinelScanCore'
import {
  executeSentinelGraphRagQuery,
  SENTINEL_GRAPHRAG_ENGINE_VERSION
} from '~~/server/utils/dkpGraphRag'

export const MCP_MODERN_VERSION = '2026-07-28'
export const MCP_LEGACY_VERSION = '2025-11-25'
const MCP_LEGACY_SUPPORTED = new Set([
  MCP_LEGACY_VERSION,
  '2025-06-18',
  '2025-03-26',
  '2024-11-05'
])
export const MCP_SUPPORTED_VERSIONS = [MCP_MODERN_VERSION, MCP_LEGACY_VERSION]
const MCP_META_VERSION_KEY = 'io.modelcontextprotocol/protocolVersion'
const MCP_SERVER_INFO = {
  name: 'devkernelpulse-mcp',
  version: '2.8.2'
}

const ALLOWED_ORIGINS = new Set([
  'https://devkernelpulse.org',
  'https://www.devkernelpulse.org',
  'https://api.devkernelpulse.org'
])

const SUPPORTED_LANGUAGES = [
  'typescript',
  'javascript',
  'python',
  'sql',
  'bash',
  'shell',
  'go',
  'rust',
  'java',
  'php',
  'yaml',
  'json',
  'dockerfile',
  'html',
  'vue'
] as const

const SCAN_ARGS_SCHEMA = z
  .object({
    code: z
      .string()
      .min(1, 'Parametro "code" obbligatorio.')
      .max(60000, 'Parametro "code" oltre 60000 caratteri.')
      .refine((v) => v.trim().length > 0, 'Parametro "code" non può essere vuoto.')
      .refine(
        (v) => Buffer.byteLength(v, 'utf8') <= SENTINEL_MAX_CODE_BYTES,
        `Parametro "code" oltre ${SENTINEL_MAX_CODE_BYTES} byte UTF-8.`
      ),
    language: z.enum(SUPPORTED_LANGUAGES).default('typescript'),
    useAi: z.boolean().default(false)
  })
  .strict()

const GRAPHRAG_ARGS_SCHEMA = z
  .object({
    query: z.string().trim().min(3, 'Parametro "query" minimo 3 caratteri.').max(500, 'Parametro "query" massimo 500 caratteri.'),
    mode: z.enum(['fast', 'audit', 'diff']).default('fast'),
    topK: z.number().int('Parametro "topK" deve essere intero.').min(1).max(20).default(6)
  })
  .strict()

export const MCP_TOOLS = [
  {
    name: 'sentinel_scan_code',
    description:
      'Esegue scansione SAST read-only su uno snippet di codice (nessuna scrittura sul Vault). Se useAi=true, fino a 6.000 caratteri di "code" vengono inviati al provider AI esterno OpenRouter.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['code'],
      properties: {
        code: { type: 'string', minLength: 1, maxLength: 60000 },
        language: {
          type: 'string',
          enum: [...SUPPORTED_LANGUAGES],
          default: 'typescript'
        },
        useAi: { type: 'boolean', default: false }
      }
    }
  },
  {
    name: 'sentinel_graphrag_audit',
    description:
      'Interroga Sentinel GraphRAG sul corpus pubblico DevKernelPulse (tenantId dkp_public). Read-only rispetto al corpus e al Vault; registra una riga di telemetria di esecuzione in dkp_graph_runs.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['query'],
      properties: {
        query: { type: 'string', minLength: 3, maxLength: 500 },
        mode: { type: 'string', enum: ['fast', 'audit', 'diff'], default: 'fast' },
        topK: { type: 'integer', minimum: 1, maximum: 20, default: 6 }
      }
    }
  }
]

const MCP_INSTRUCTIONS =
  'Read-only SAST and public GraphRAG audit tools (corpus: dkp_public). Zero Vault writes. Setting useAi=true on sentinel_scan_code sends up to 6,000 chars of code to OpenRouter. sentinel_graphrag_audit writes one execution telemetry row to dkp_graph_runs.'

const MCP_AUTH_FAIL_LIMIT_PER_MIN = 20
let mcpRateLimitReady = false

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

function jsonRpcError(id: any, code: number, message: string, data?: unknown) {
  return {
    jsonrpc: '2.0',
    id: id ?? null,
    error: {
      code,
      message,
      ...(data !== undefined ? { data } : {})
    }
  }
}

function currentWindowBounds(windowSeconds = 60) {
  const nowMs = Date.now()
  const windowMs = windowSeconds * 1000
  const windowStartMs = Math.floor(nowMs / windowMs) * windowMs
  return {
    windowStartIso: new Date(windowStartMs).toISOString(),
    resetEpochSec: Math.ceil((windowStartMs + windowMs) / 1000),
    retryAfterSec: Math.max(1, Math.ceil((windowStartMs + windowMs - nowMs) / 1000))
  }
}

async function consumeMcpRpmFailClosed(
  db: any,
  bucketKey: string,
  limit: number
): Promise<
  | { ok: true; remaining: number; resetEpochSec: number; count: number }
  | { ok: false; reason: 'LIMITED'; resetEpochSec: number; retryAfterSec: number; count: number }
  | { ok: false; reason: 'DB_ERROR' }
> {
  try {
    if (!mcpRateLimitReady) {
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS dkp_rate_limit_buckets (
          bucket_key VARCHAR(160) NOT NULL,
          window_start TIMESTAMPTZ NOT NULL,
          count INTEGER NOT NULL DEFAULT 1,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          PRIMARY KEY (bucket_key, window_start)
        );
      `)
      mcpRateLimitReady = true
    }

    const { windowStartIso, resetEpochSec, retryAfterSec } = currentWindowBounds(60)
    const res = await db.execute(sql`
      INSERT INTO dkp_rate_limit_buckets (bucket_key, window_start, count, updated_at)
      VALUES (${bucketKey}, ${windowStartIso}::timestamptz, 1, NOW())
      ON CONFLICT (bucket_key, window_start)
      DO UPDATE SET count = dkp_rate_limit_buckets.count + 1, updated_at = NOW()
      RETURNING count::int AS count;
    `)
    const row = extractRows(res)[0]
    if (!row) {
      return { ok: false, reason: 'DB_ERROR' }
    }
    const count = Number(row.count || 1)
    if (Math.random() < 0.01) {
      db.execute(sql`
        DELETE FROM dkp_rate_limit_buckets
        WHERE window_start < NOW() - INTERVAL '2 hours';
      `).catch(() => null)
    }
    if (count > limit) {
      return { ok: false, reason: 'LIMITED', resetEpochSec, retryAfterSec, count }
    }
    return { ok: true, remaining: Math.max(0, limit - count), resetEpochSec, count }
  } catch {
    return { ok: false, reason: 'DB_ERROR' }
  }
}

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store, max-age=0')

  // Feature flag: default OFF in produzione finché non viene abilitato esplicitamente
  if (String(process.env.DKP_MCP_ENABLED || 'false').toLowerCase() !== 'true') {
    throw createError({ statusCode: 404, statusMessage: 'MCP endpoint non abilitato.' })
  }

  // Validazione Origin: assente consentito (proxy CLI stdio); presente ma fuori allowlist -> 403
  const origin = String(getHeader(event, 'origin') || '').trim()
  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    throw createError({ statusCode: 403, statusMessage: 'Origin non autorizzato per /api/mcp.' })
  }

  // Validazione Content-Type per Streamable HTTP
  const contentType = String(getHeader(event, 'content-type') || '').trim().toLowerCase()
  if (!contentType.startsWith('application/json')) {
    throw createError({ statusCode: 415, statusMessage: 'Content-Type application/json obbligatorio.' })
  }

  // Autenticazione obbligatoria con Bearer dkp_live_... (niente GUEST)
  const authHeader = String(getHeader(event, 'authorization') || '').trim()
  const bearerMatch = authHeader.match(/^Bearer\s+(dkp_live_\S+)$/i)
  if (!bearerMatch?.[1]) {
    throw createError({ statusCode: 401, statusMessage: 'Header Authorization: Bearer dkp_live_... obbligatorio.' })
  }

  const db = await getDb()
  if (!db) {
    throw createError({ statusCode: 503, statusMessage: 'Database non disponibile.' })
  }

  // Anti-DoS event loop: blocca brute-force di dkp_live_* casuali prima di scryptSync
  const clientIp = getTrustedClientIp(event)
  const authFailBucket = `mcp_authfail:${clientIp}`
  const { windowStartIso: afWin, resetEpochSec: afReset, retryAfterSec: afRetry } = currentWindowBounds(60)
  if (mcpRateLimitReady) {
    const afPeek = await db.execute(sql`
      SELECT count::int AS count
      FROM dkp_rate_limit_buckets
      WHERE bucket_key = ${authFailBucket} AND window_start = ${afWin}::timestamptz
      LIMIT 1;
    `).catch(() => null)
    if (Number(extractRows(afPeek)[0]?.count || 0) >= MCP_AUTH_FAIL_LIMIT_PER_MIN) {
      setResponseHeaders(event, {
        'X-RateLimit-Limit': String(MCP_AUTH_FAIL_LIMIT_PER_MIN),
        'X-RateLimit-Remaining': '0',
        'X-RateLimit-Reset': String(afReset),
        'Retry-After': String(afRetry)
      })
      throw createError({ statusCode: 429, statusMessage: 'Troppi tentativi API Key non validi. Riprova tra un minuto.' })
    }
  }

  const apiKeyCtx = await verifyDkpApiKey(db, bearerMatch[1].trim(), false)
  if (!apiKeyCtx) {
    await consumeMcpRpmFailClosed(db, authFailBucket, MCP_AUTH_FAIL_LIMIT_PER_MIN)
    throw createError({ statusCode: 401, statusMessage: 'API Key non valida o revocata.' })
  }

  const tier = String(apiKeyCtx.role || 'FREE').toUpperCase()
  const isAdminKey = tier === 'ADMIN'

  // Rate limit RPM fail-closed su /api/mcp (previene DoS anche su initialize/discover/tools/list)
  if (!isAdminKey) {
    const rpmLimit = Math.max(10, Number(apiKeyCtx.rateLimitRpm || 120))
    const rpm = await consumeMcpRpmFailClosed(db, `apikey:${apiKeyCtx.source}:${apiKeyCtx.id}`, rpmLimit)
    if (!rpm.ok) {
      if (rpm.reason === 'DB_ERROR') {
        throw createError({ statusCode: 503, statusMessage: 'Servizio rate limit temporaneamente non disponibile.' })
      }
      setResponseHeaders(event, {
        'X-RateLimit-Limit': String(rpmLimit),
        'X-RateLimit-Remaining': '0',
        'X-RateLimit-Reset': String(rpm.resetEpochSec),
        'Retry-After': String(rpm.retryAfterSec)
      })
      throw createError({ statusCode: 429, statusMessage: `Rate limit superato (${rpm.count}/${rpmLimit} req/min).` })
    }
    setResponseHeaders(event, {
      'X-RateLimit-Limit': String(rpmLimit),
      'X-RateLimit-Remaining': String(rpm.remaining),
      'X-RateLimit-Reset': String(rpm.resetEpochSec)
    })
  }

  const body = (await readBody(event).catch(() => null)) as any
  if (!body || typeof body !== 'object' || Array.isArray(body) || body.jsonrpc !== '2.0' || typeof body.method !== 'string') {
    setResponseStatus(event, 400)
    return jsonRpcError(body?.id, -32600, 'Invalid JSON-RPC 2.0 Request')
  }

  const hasId = Object.prototype.hasOwnProperty.call(body, 'id') && body.id !== undefined
  const id = hasId ? body.id : undefined
  if (hasId && id !== null && typeof id !== 'string' && typeof id !== 'number') {
    setResponseStatus(event, 400)
    return jsonRpcError(null, -32600, 'Invalid JSON-RPC 2.0 Request id')
  }

  const method = body.method.trim()
  const params = body.params && typeof body.params === 'object' && !Array.isArray(body.params)
    ? body.params
    : {}

  const headerProtocolVersion = String(getHeader(event, 'mcp-protocol-version') || '').trim()
  const headerMethod = String(getHeader(event, 'mcp-method') || '').trim()
  const headerName = String(getHeader(event, 'mcp-name') || '').trim()
  const metaVersion = String(params?._meta?.[MCP_META_VERSION_KEY] || '').trim()

  if (headerProtocolVersion && headerProtocolVersion !== MCP_MODERN_VERSION && !MCP_LEGACY_SUPPORTED.has(headerProtocolVersion)) {
    setResponseStatus(event, 400)
    return jsonRpcError(id, -32002, `Unsupported MCP-Protocol-Version: ${headerProtocolVersion}`, {
      supportedVersions: MCP_SUPPORTED_VERSIONS
    })
  }

  if (metaVersion && metaVersion !== MCP_MODERN_VERSION && !MCP_LEGACY_SUPPORTED.has(metaVersion)) {
    setResponseStatus(event, 400)
    return jsonRpcError(id, -32002, `Unsupported protocol version in _meta: ${metaVersion}`, {
      supportedVersions: MCP_SUPPORTED_VERSIONS
    })
  }

  if (headerProtocolVersion && metaVersion && headerProtocolVersion !== metaVersion) {
    setResponseStatus(event, 400)
    return jsonRpcError(id, -32600, 'Mismatch between MCP-Protocol-Version header and params._meta protocolVersion')
  }

  const isModernEra =
    headerProtocolVersion === MCP_MODERN_VERSION ||
    metaVersion === MCP_MODERN_VERSION ||
    method === 'server/discover'

  if (isModernEra) {
    setResponseHeader(event, 'MCP-Protocol-Version', MCP_MODERN_VERSION)

    // Su Streamable HTTP 2026-07-28, se la richiesta dichiara la revisione moderna via header,
    // Mcp-Method è obbligatorio (e Mcp-Name per tools/call).
    if (headerProtocolVersion === MCP_MODERN_VERSION) {
      if (!headerMethod) {
        setResponseStatus(event, 400)
        return jsonRpcError(id, -32600, 'Missing required header: Mcp-Method')
      }
      if (headerMethod !== method) {
        setResponseStatus(event, 400)
        return jsonRpcError(id, -32600, 'Mcp-Method header does not match JSON-RPC method')
      }
      if (method === 'tools/call') {
        const expectedName = String(params?.name || '').trim()
        if (!headerName) {
          setResponseStatus(event, 400)
          return jsonRpcError(id, -32600, 'Missing required header: Mcp-Name for tools/call')
        }
        if (headerName !== expectedName) {
          setResponseStatus(event, 400)
          return jsonRpcError(id, -32600, 'Mcp-Name header does not match params.name')
        }
      }
    } else {
      if (headerMethod && headerMethod !== method) {
        setResponseStatus(event, 400)
        return jsonRpcError(id, -32600, 'Mcp-Method header does not match JSON-RPC method')
      }
      if (method === 'tools/call' && headerName && headerName !== String(params?.name || '').trim()) {
        setResponseStatus(event, 400)
        return jsonRpcError(id, -32600, 'Mcp-Name header does not match params.name')
      }
    }
  } else {
    setResponseHeader(event, 'MCP-Protocol-Version', headerProtocolVersion || MCP_LEGACY_VERSION)
  }

  // Semantica Streamable HTTP per notifiche JSON-RPC (senza "id"): 202 Accepted, body vuoto
  if (!hasId) {
    return sendNoContent(event, 202)
  }

  if (method === 'server/discover') {
    return {
      jsonrpc: '2.0',
      id,
      result: {
        resultType: 'complete',
        supportedVersions: MCP_SUPPORTED_VERSIONS,
        capabilities: { tools: {} },
        _meta: {
          'io.modelcontextprotocol/serverInfo': MCP_SERVER_INFO
        },
        instructions: MCP_INSTRUCTIONS,
        ttlMs: 3600000,
        cacheScope: 'public'
      }
    }
  }

  if (method === 'initialize') {
    if (headerProtocolVersion === MCP_MODERN_VERSION || metaVersion === MCP_MODERN_VERSION) {
      setResponseStatus(event, 400)
      return jsonRpcError(id, -32601, 'initialize handshake is not used in MCP 2026-07-28; call server/discover instead')
    }
    const requested = String(params?.protocolVersion || '').trim()
    const negotiated = MCP_LEGACY_SUPPORTED.has(requested) ? requested : MCP_LEGACY_VERSION
    setResponseHeader(event, 'MCP-Protocol-Version', negotiated)
    return {
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: negotiated,
        capabilities: { tools: {} },
        serverInfo: MCP_SERVER_INFO,
        instructions: MCP_INSTRUCTIONS
      }
    }
  }

  if (method === 'ping') {
    return {
      jsonrpc: '2.0',
      id,
      result: {}
    }
  }

  if (method === 'tools/list') {
    return {
      jsonrpc: '2.0',
      id,
      result: { tools: MCP_TOOLS }
    }
  }

  if (method !== 'tools/call') {
    return jsonRpcError(id, -32601, `Method not found: ${method}`)
  }

  const toolName = String(params?.name || '').trim()
  const rawArgs = params?.arguments

  if (rawArgs !== undefined && (!rawArgs || typeof rawArgs !== 'object' || Array.isArray(rawArgs))) {
    return jsonRpcError(id, -32602, 'Parametro "arguments" deve essere un oggetto JSON.')
  }
  const args = rawArgs ?? {}

  if (toolName !== 'sentinel_scan_code' && toolName !== 'sentinel_graphrag_audit') {
    return jsonRpcError(id, -32602, `Tool non riconosciuto: ${toolName}`)
  }

  // Validazione rigorosa PRIMA del consumo quota mensile (nessun addebito su richieste invalide)
  if (toolName === 'sentinel_scan_code') {
    const parsed = SCAN_ARGS_SCHEMA.safeParse(args)
    if (!parsed.success) {
      return jsonRpcError(id, -32602, 'Parametri non validi per sentinel_scan_code.', parsed.error.issues)
    }

    const quota = await consumeDkpApiKeyQuotaAtomic(db, apiKeyCtx)
    if (!quota.ok) {
      if (quota.reason === 'KEY_REVOKED') {
        throw createError({ statusCode: 401, statusMessage: 'API Key non valida o revocata.' })
      }
      if (quota.reason === 'DB_ERROR') {
        throw createError({ statusCode: 503, statusMessage: 'Servizio verifica quota temporaneamente non disponibile.' })
      }
      setResponseHeaders(event, {
        'X-RateLimit-Limit-Monthly': String(quota.maxQuota),
        'X-RateLimit-Remaining-Monthly': '0',
        'X-RateLimit-Tier': tier
      })
      throw createError({
        statusCode: 429,
        statusMessage: `Quota limite mensile superata per il piano ${tier} (${quota.currentUsage}/${quota.maxQuota} chiamate).`
      })
    }

    setResponseHeaders(event, {
      'X-RateLimit-Limit-Monthly': quota.isAdminTier ? 'Unlimited' : String(quota.maxQuota),
      'X-RateLimit-Remaining-Monthly': quota.isAdminTier ? 'Unlimited' : String(quota.remaining),
      'X-RateLimit-Tier': tier
    })

    const { code, language, useAi } = parsed.data
    let scan
    try {
      scan = await executeSentinelScanCore({
        code,
        language,
        filename: `mcp-snippet.${language}`,
        useAi,
        tier
      })
    } catch (err: any) {
      console.error('[MCP sentinel_scan_code] errore runtime:', err?.message || err)
      return jsonRpcError(id, -32603, 'Errore interno durante sentinel_scan_code.')
    }

    return {
      jsonrpc: '2.0',
      id,
      result: {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              ...scan,
              vaultNotarized: false,
              evidence: {
                status: 'SUPPORTED',
                engineVersion: scan.engine,
                producerVersion: scan.engine,
                observedAt: new Date().toISOString(),
                inputDigest: {
                  algorithm: 'sha256',
                  value: scan.inputSha256
                },
                documentationUrl: 'https://devkernelpulse.org/tools/sentinel-scan',
                externalTransfer: useAi
                  ? { provider: 'openrouter', maxInputChars: 6000, aiUsed: scan.aiUsed }
                  : null,
                limitations: [
                  'Lo SHA-256 è un\'impronta crittografica dell\'input, non una firma né una prova di correttezza.',
                  'Scansione statica read-only: nessuna scrittura eseguita sul Vault.'
                ]
              }
            })
          }
        ]
      }
    }
  }

  // sentinel_graphrag_audit
  const parsed = GRAPHRAG_ARGS_SCHEMA.safeParse(args)
  if (!parsed.success) {
    return jsonRpcError(id, -32602, 'Parametri non validi per sentinel_graphrag_audit.', parsed.error.issues)
  }

  const quota = await consumeDkpApiKeyQuotaAtomic(db, apiKeyCtx)
  if (!quota.ok) {
    if (quota.reason === 'KEY_REVOKED') {
      throw createError({ statusCode: 401, statusMessage: 'API Key non valida o revocata.' })
    }
    if (quota.reason === 'DB_ERROR') {
      throw createError({ statusCode: 503, statusMessage: 'Servizio verifica quota temporaneamente non disponibile.' })
    }
    setResponseHeaders(event, {
      'X-RateLimit-Limit-Monthly': String(quota.maxQuota),
      'X-RateLimit-Remaining-Monthly': '0',
      'X-RateLimit-Tier': tier
    })
    throw createError({
      statusCode: 429,
      statusMessage: `Quota limite mensile superata per il piano ${tier} (${quota.currentUsage}/${quota.maxQuota} chiamate).`
    })
  }

  setResponseHeaders(event, {
    'X-RateLimit-Limit-Monthly': quota.isAdminTier ? 'Unlimited' : String(quota.maxQuota),
    'X-RateLimit-Remaining-Monthly': quota.isAdminTier ? 'Unlimited' : String(quota.remaining),
    'X-RateLimit-Tier': tier
  })

  const { query, mode, topK } = parsed.data
  let rag
  try {
    rag = await executeSentinelGraphRagQuery({
      query,
      mode,
      topK,
      tenantId: 'dkp_public',
      tier,
      apiKeyId: apiKeyCtx.id,
      apiKeySource: apiKeyCtx.source
    })
  } catch (err: any) {
    console.error('[MCP sentinel_graphrag_audit] errore runtime:', err?.message || err)
    return jsonRpcError(id, -32603, 'Errore interno durante sentinel_graphrag_audit.')
  }

  const status = rag.verdict === 'ABSTAIN' ? 'ABSTAIN' : rag.verdict === 'PASS' ? 'SUPPORTED' : 'PARTIAL'
  return {
    jsonrpc: '2.0',
    id,
    result: {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            ...rag,
            vaultNotarized: false,
            telemetryRecorded: rag.runId !== null && !rag.cached,
            evidence: {
              status,
              engineVersion: SENTINEL_GRAPHRAG_ENGINE_VERSION,
              producerVersion: SENTINEL_GRAPHRAG_ENGINE_VERSION,
              observedAt: new Date().toISOString(),
              corpusTenant: 'dkp_public',
              documentationUrl: 'https://devkernelpulse.org/tools/sentinel-graphrag',
              limitations: [
                'Interrogazione read-only limitata al corpus pubblico dkp_public.',
                'Nessuna notarizzazione eseguita sul Vault.',
                'L\'esecuzione registra una riga di telemetria in dkp_graph_runs.'
              ]
            }
          })
        }
      ]
    }
  }
})
