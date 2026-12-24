// server/utils/dkpNexus.ts
import { sql } from 'drizzle-orm'

export interface SentinelFinding {
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'INFO'
  code: string
  message: string
  recommendation: string
}

export interface SentinelInspectionResult {
  safe: boolean
  blocked: boolean
  riskScore: number
  findings: SentinelFinding[]
}

let nexusSchemaReady = false

export async function ensureDkpNexusSchema(db: any) {
  if (nexusSchemaReady || !db) return
  const statements = [
    sql`
      CREATE TABLE IF NOT EXISTS nexus_workspaces (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL,
        name VARCHAR(120) NOT NULL DEFAULT 'Default DKP Workspace',
        collection_json TEXT NOT NULL DEFAULT '[]',
        encrypted_env_json TEXT NOT NULL DEFAULT '{}',
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `,
    sql`
      CREATE TABLE IF NOT EXISTS nexus_request_history (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL,
        method VARCHAR(12) NOT NULL,
        url TEXT NOT NULL,
        request_headers_json TEXT,
        request_body TEXT,
        response_status INTEGER,
        response_body TEXT,
        latency_ms INTEGER DEFAULT 0,
        sentinel_score INTEGER DEFAULT 100,
        sentinel_blocked BOOLEAN DEFAULT FALSE,
        findings_json TEXT DEFAULT '[]',
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `,
    sql`CREATE INDEX IF NOT EXISTS idx_nexus_ws_user ON nexus_workspaces(user_id);`,
    sql`CREATE INDEX IF NOT EXISTS idx_nexus_hist_user ON nexus_request_history(user_id, id DESC);`
  ]

  for (const stmt of statements) {
    await db.execute(stmt).catch(() => null)
  }
  nexusSchemaReady = true
}

/**
 * Sentinel Network Pre-Flight & Post-Flight Security Inspection
 */
export function runSentinelApiInspection(params: {
  method: string
  url: string
  headers: Record<string, string>
  body?: string
  blockOnHighRisk?: boolean
}): SentinelInspectionResult {
  const findings: SentinelFinding[] = []
  const rawCombined = `${params.url}\n${JSON.stringify(params.headers || {})}\n${params.body || ''}`

  // 1. SSRF / Cloud Metadata & Internal Network Guard
  const ssrfRegex = /(127\.0\.0\.1|0\.0\.0\.0|169\.254\.169\.254|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|file:\/\/|gopher:\/\/)/i
  const isLocalDev = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(params.url.trim())
  if (!isLocalDev && ssrfRegex.test(params.url)) {
    findings.push({
      severity: 'CRITICAL',
      code: 'SENTINEL_SSRF_PROBE',
      message: 'Rilevato tentativo di accesso a rete interna o endpoint Cloud Metadata (SSRF).',
      recommendation: 'Utilizza esclusivamente host pubblici verificati o endpoint API autorizzati.'
    })
  }

  // 2. SQL Injection Pattern Detection
  const sqliRegex = /(\bUNION\s+SELECT\b|\bOR\s+1\s*=\s*1\b|\bDROP\s+TABLE\b|\bSLEEP\s*\(\d+\)|\bBENCHMARK\s*\(|'--|\bEXEC\s+xp_)/i
  if (sqliRegex.test(rawCombined)) {
    findings.push({
      severity: 'CRITICAL',
      code: 'SENTINEL_SQLI_VECTOR',
      message: 'Rilevato pattern compatibile con SQL Injection nella query o nel payload.',
      recommendation: 'Sanitizza gli input e utilizza query parametrizzate (Pure SQL placeholders).'
    })
  }

  // 3. XSS / Script Injection Detection
  const xssRegex = /(<\s*script\b|javascript\s*:|onerror\s*=|onload\s*=|document\.cookie|eval\s*\()/i
  if (xssRegex.test(rawCombined)) {
    findings.push({
      severity: 'HIGH',
      code: 'SENTINEL_XSS_PAYLOAD',
      message: 'Rilevato vettore Cross-Site Scripting (XSS) o esecuzione JS inline nel payload.',
      recommendation: 'Codifica i caratteri HTML e rimuovi script eseguibili dai campi JSON.'
    })
  }

  // 4. Plaintext Secret / API Key in Query String
  if (/[?&](api_key|apikey|token|secret|password|dkp_key)=/i.test(params.url)) {
    findings.push({
      severity: 'HIGH',
      code: 'SENTINEL_SECRET_IN_URL',
      message: 'Chiave API o credenziale esposta in chiaro nei query parameters dell’URL.',
      recommendation: 'Sposta il token nell’header Authorization: Bearer {{DKP_API_KEY}}.'
    })
  }

  // 5. Transport Security Audit (HTTP vs HTTPS)
  if (params.url.startsWith('http://') && !isLocalDev) {
    findings.push({
      severity: 'MEDIUM',
      code: 'SENTINEL_INSECURE_HTTP',
      message: 'Connessione non cifrata su HTTP in chiaro verso host esterno.',
      recommendation: 'Forza TLS 1.3 passando a https:// per proteggere token e payload.'
    })
  }

  let penalty = 0
  for (const f of findings) {
    if (f.severity === 'CRITICAL') penalty += 55
    else if (f.severity === 'HIGH') penalty += 35
    else if (f.severity === 'MEDIUM') penalty += 15
    else penalty += 5
  }

  const riskScore = Math.max(0, 100 - penalty)
  const hasCriticalOrHigh = findings.some((f) => f.severity === 'CRITICAL' || f.severity === 'HIGH')
  const blocked = hasCriticalOrHigh

  return {
    safe: !hasCriticalOrHigh,
    blocked,
    riskScore,
    findings
  }
}

/**
 * Smart OpenAPI 3.1 Schema Inference (BEMYAGENT.md standard)
 */
function inferJsonSchema(value: any): Record<string, any> {
  if (value === null || value === undefined) return { type: 'string', nullable: true }
  if (Array.isArray(value)) {
    return {
      type: 'array',
      items: value.length > 0 ? inferJsonSchema(value[0]) : { type: 'object' }
    }
  }
  if (typeof value === 'boolean') return { type: 'boolean', example: value }
  if (typeof value === 'number') {
    return Number.isInteger(value)
      ? { type: 'integer', example: value }
      : { type: 'number', example: value }
  }
  if (typeof value === 'string') {
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) {
      return { type: 'string', format: 'uuid', example: value }
    }
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(value)) {
      return { type: 'string', format: 'date-time', example: value }
    }
    if (/^https?:\/\//i.test(value)) {
      return { type: 'string', format: 'uri', example: value }
    }
    return { type: 'string', example: value.length > 60 ? `${value.slice(0, 60)}...` : value }
  }
  if (typeof value === 'object') {
    const properties: Record<string, any> = {}
    for (const [k, v] of Object.entries(value)) {
      properties[k] = inferJsonSchema(v)
    }
    return { type: 'object', properties }
  }
  return { type: 'string' }
}

export function buildSmartOpenApiSpec(params: {
  method: string
  url: string
  requestBody?: string
  responseStatus: number
  responseBody?: string
}) {
  let parsedUrl: URL
  try {
    parsedUrl = new URL(params.url)
  } catch {
    parsedUrl = new URL('https://devkernelpulse.org/api/v1/endpoint')
  }

  let parsedReq: any = null
  let parsedRes: any = null
  try {
    if (params.requestBody) parsedReq = JSON.parse(params.requestBody)
  } catch {}
  try {
    if (params.responseBody) parsedRes = JSON.parse(params.responseBody)
  } catch {}

  const methodLower = params.method.toLowerCase()
  const pathOperation: Record<string, any> = {
    summary: `Auto-documented ${params.method.toUpperCase()} ${parsedUrl.pathname}`,
    description: 'Generato automaticamente da DKP Nexus API Explorer seguendo il protocollo BEMYAGENT.md.',
    tags: ['DKP Nexus Inferred'],
    security: [{ DkpBearerAuth: [] }],
    responses: {
      [String(params.responseStatus || 200)]: {
        description: 'Risposta osservata dal runtime',
        content: {
          'application/json': {
            schema: parsedRes ? inferJsonSchema(parsedRes) : { type: 'object' }
          }
        }
      }
    }
  }

  if (parsedReq && ['post', 'put', 'patch'].includes(methodLower)) {
    pathOperation.requestBody = {
      required: true,
      content: {
        'application/json': {
          schema: inferJsonSchema(parsedReq)
        }
      }
    }
  }

  return {
    openapi: '3.1.0',
    info: {
      title: `DKP Nexus Smart Spec — ${parsedUrl.hostname}`,
      version: '2.8.0-PURE-SQL-NEXT',
      'x-bemyagent-manifest': '/BEMYAGENT.md'
    },
    servers: [{ url: `${parsedUrl.protocol}//${parsedUrl.host}` }],
    components: {
      securitySchemes: {
        DkpBearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'dkp_live_token'
        }
      }
    },
    paths: {
      [parsedUrl.pathname]: {
        [methodLower]: pathOperation
      }
    }
  }
}

/**
 * AI Auto-Healing Engine per endpoint evoluti o errori di validazione
 */
export function computeAutoHealingSuggestion(params: {
  method: string
  url: string
  requestBody?: string
  responseStatus: number
  responseBody?: string
  previousSuccessBody?: string | null
}) {
  if (params.responseStatus >= 200 && params.responseStatus < 300) {
    return null
  }

  const suggestions: string[] = []
  let patchedBody = params.requestBody || ''
  let patchedUrl = params.url

  if (params.responseStatus === 401 || params.responseStatus === 403) {
    suggestions.push('Aggiungi o aggiorna l’header `Authorization: Bearer {{DKP_API_KEY}}` con una chiave attiva `dkp_live_...`.')
  }

  if (params.responseStatus === 404 && params.url.includes('/api/v1/')) {
    patchedUrl = params.url.replace('/api/v1/', '/api/')
    suggestions.push(`Endpoint v1 non trovato: rilevato mapping compatibile su ${patchedUrl}.`)
  }

  if (params.responseStatus === 400 || params.responseStatus === 422) {
    const errText = String(params.responseBody || '').toLowerCase()
    try {
      const currentObj = params.requestBody ? JSON.parse(params.requestBody) : {}
      const prevObj = params.previousSuccessBody ? JSON.parse(params.previousSuccessBody) : {}

      // Ripristina campi presenti nell'ultima chiamata 200 OK ma mancanti oggi
      for (const [k, v] of Object.entries(prevObj)) {
        if (!(k in currentObj)) {
          currentObj[k] = v
          suggestions.push(`Campo obbligatorio mancante "${k}" ripristinato dallo storico 200 OK.`)
        }
      }

      if (errText.includes('title') && !currentObj.title) {
        currentObj.title = 'DKP Auto-Healed Payload'
        suggestions.push('Aggiunto campo richiesto "title".')
      }
      if (errText.includes('username') && !currentObj.username) {
        currentObj.username = '{{DKP_USERNAME}}'
        suggestions.push('Aggiunto placeholder "{{DKP_USERNAME}}" per il campo richiesto "username".')
      }

      patchedBody = JSON.stringify(currentObj, null, 2)
    } catch {
      suggestions.push('Il body non è un JSON valido: assicurati di impostare Content-Type: application/json.')
    }
  }

  if (suggestions.length === 0) {
    suggestions.push(`L'endpoint ha risposto HTTP ${params.responseStatus}. Verifica metodo (${params.method}) e parametri richiesti.`)
  }

  return {
    detectedIssue: `HTTP ${params.responseStatus} — Schema / Auth Drift rilevato`,
    suggestions,
    patchedUrl,
    patchedBody
  }
}