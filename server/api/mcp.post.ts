// server/api/mcp.post.ts
import { defineEventHandler, readBody, getHeader, setResponseHeader, createError } from 'h3'
import { getDb } from '~~/server/utils/db'
import { verifyDkpApiKey } from '~~/server/utils/verifyDkpApiKey'
import { executeSentinelScanCore, SENTINEL_MAX_CODE_BYTES, SENTINEL_ENGINE_SAST_VERSION } from '~~/server/utils/sentinelScanCore'
import { executeSentinelGraphRagQuery } from '~~/server/utils/dkpGraphRag'

const ALLOWED_ORIGINS = new Set([
  'https://devkernelpulse.org',
  'https://www.devkernelpulse.org',
  'https://api.devkernelpulse.org'
])

const SUPPORTED_LANGUAGES = new Set([
  'typescript', 'javascript', 'python', 'sql', 'bash', 'shell', 'go', 'rust', 'java', 'php', 'yaml', 'json', 'dockerfile', 'html', 'vue'
])

const MCP_TOOLS = [
  {
    name: 'sentinel_scan_code',
    description: 'Esegue scansione SAST read-only su uno snippet di codice (nessuna scrittura sul Vault). Se useAi=true, lo snippet (max 6000 char) viene inviato a un provider AI esterno.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['code'],
      properties: {
        code: { type: 'string', minLength: 1, maxLength: 60000 },
        language: { type: 'string', default: 'typescript' },
        useAi: { type: 'boolean', default: false }
      }
    }
  },
  {
    name: 'sentinel_graphrag_audit',
    description: 'Interroga Sentinel GraphRAG sul corpus pubblico DevKernelPulse (tenantId dkp_public, sola lettura).',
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

function jsonRpcError(id: any, code: number, message: string) {
  return {
    jsonrpc: '2.0',
    id: id ?? null,
    error: { code, message }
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

  // Riusa la verifica fatta da rateLimit.ts se presente; altrimenti verifica senza doppio consumo
  let apiKeyCtx = (event.context as any)?.apiKey
  if (!apiKeyCtx?.id) {
    const verified = await verifyDkpApiKey(db, bearerMatch[1].trim(), false)
    if (!verified) {
      throw createError({ statusCode: 401, statusMessage: 'API Key non valida o revocata.' })
    }
    apiKeyCtx = verified
  }

  const body = (await readBody(event).catch(() => null)) as any
  if (!body || body.jsonrpc !== '2.0' || typeof body.method !== 'string') {
    return jsonRpcError(body?.id, -32600, 'Invalid JSON-RPC 2.0 Request')
  }

  const { id, method, params } = body

  if (method === 'initialize') {
    return {
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: '2026-07-28',
        capabilities: { tools: {} },
        serverInfo: {
          name: 'devkernelpulse-mcp',
          version: '2.8.0'
        }
      }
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
  const args = (params?.arguments && typeof params.arguments === 'object') ? params.arguments : {}

  if (toolName === 'sentinel_scan_code') {
    const code = typeof args.code === 'string' ? args.code : ''
    if (!code.trim() || code.length > 60000 || Buffer.byteLength(code, 'utf8') > SENTINEL_MAX_CODE_BYTES) {
      return jsonRpcError(id, -32602, 'Parametro "code" non valido o oltre 60 KB UTF-8.')
    }
    const language = String(args.language || 'typescript').trim().toLowerCase()
    if (!SUPPORTED_LANGUAGES.has(language)) {
      return jsonRpcError(id, -32602, `Linguaggio non supportato: ${language}`)
    }
    const useAi = args.useAi === true
    const tier = String(apiKeyCtx.role || 'FREE').toUpperCase()

    const scan = await executeSentinelScanCore({
      code,
      language,
      filename: `mcp-snippet.${language}`,
      useAi,
      tier
    })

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
                producerVersion: scan.engine,
                observedAt: new Date().toISOString(),
                sources: [{ url: 'https://devkernelpulse.org/tools/sentinel-scan', sha256: scan.inputSha256 }],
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

  if (toolName === 'sentinel_graphrag_audit') {
    const query = typeof args.query === 'string' ? args.query.trim() : ''
    if (query.length < 3 || query.length > 500) {
      return jsonRpcError(id, -32602, 'Parametro "query" richiesto (3..500 caratteri).')
    }
    const mode = ['fast', 'audit', 'diff'].includes(args.mode) ? args.mode : 'fast'
    const topK = Number.isInteger(args.topK) ? Math.min(20, Math.max(1, args.topK)) : 6

    const rag = await executeSentinelGraphRagQuery({
      query,
      mode,
      topK,
      tenantId: 'dkp_public'
    } as any)

    const status = (rag as any)?.abstained ? 'ABSTAIN' : 'PARTIAL'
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
              evidence: {
                status,
                producerVersion: SENTINEL_ENGINE_SAST_VERSION,
                observedAt: new Date().toISOString(),
                sources: [],
                limitations: [
                  'Interrogazione limitata al corpus pubblico dkp_public.',
                  'Nessuna notarizzazione eseguita sul Vault.'
                ]
              }
            })
          }
        ]
      }
    }
  }

  return jsonRpcError(id, -32602, `Tool non riconosciuto: ${toolName}`)
})