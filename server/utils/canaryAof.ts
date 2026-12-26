// server/utils/canaryAof.ts
// DKP Sentinel Network - Active Deception / Canary AOF (100% Pure SQL on Neon)
import crypto from 'node:crypto'
import { isIP } from 'node:net'
import { sql } from 'drizzle-orm'
import {
  getHeader,
  getMethod,
  getRequestURL,
  readBody,
  setResponseHeader,
  setResponseStatus,
  type H3Event
} from 'h3'
import { getTrustedClientIp } from '~~/server/utils/clientIp'
import { getDb } from '~~/server/utils/db'

export type CanaryEventType = 'DECOY_ROUTE_HIT' | 'HONEY_TOKEN_REUSE' | 'PROMPT_TRIPWIRE'
export type CanaryAgentMode = 'DRY_RUN' | 'ENFORCE' | 'ALLOWLISTED_TEST'

export interface CanaryTokenCheck {
  matched: boolean
  kind: 'honey_token' | 'invisible_tripwire' | null
  tokenHint: string | null
}

export interface CanaryEventResult {
  threatId: string
  mode: CanaryAgentMode
  deduped: boolean
  vaultBlockNumber: number | null
  vaultHash: string | null
  cfSynced: boolean
  dbLogged: boolean
  autoBanned: boolean
}

export const CANARY_DECOY_ROUTES = [
  '/api/v1/internal/debug-keys',
  '/api/admin/export-vault'
] as const

const CANARY_DECOY_SET = new Set<string>(CANARY_DECOY_ROUTES)
const CANARY_TOKEN_REGEX = /\bdkp_canary_[a-z0-9_-]{8,64}\b/i
const TRIPWIRE_MARKER = '\u200B\u2060\u200C\u2060\u200D\u2060'

const DEDUPE_WINDOW_MS = 5 * 60 * 1000
const MAX_DEDUPE_ENTRIES = 2000
const EPHEMERAL_BOOT_KEY = crypto.randomBytes(32).toString('hex')
let warnedEphemeralSecret = false

const dedupeMap = new Map<string, { firstAt: number; count: number }>()

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

function getSafeRuntimeConfig(event?: H3Event): Record<string, any> {
  try {
    return (useRuntimeConfig as any)(event) || {}
  } catch {
    return {}
  }
}

function getCanaryHmacSecret(event?: H3Event): string {
  const cfg = getSafeRuntimeConfig(event)
  const dedicated = String(
    process.env.CANARY_HMAC_SECRET ||
    cfg.canaryHmacSecret ||
    ''
  ).trim()
  if (dedicated.length >= 32) return dedicated

  const fallback = String(
    process.env.NUXT_ADMIN_SECRET ||
    cfg.adminSecret ||
    ''
  ).trim()
  if (fallback.length >= 32) {
    if (!warnedEphemeralSecret) {
      warnedEphemeralSecret = true
      console.warn('[canaryAof] CANARY_HMAC_SECRET dedicato assente: fallback temporaneo a NUXT_ADMIN_SECRET.')
    }
    return fallback
  }

  if (!warnedEphemeralSecret) {
    warnedEphemeralSecret = true
    console.warn('[canaryAof] CANARY_HMAC_SECRET / NUXT_ADMIN_SECRET assente o < 32 caratteri: uso chiave effimera per processo.')
  }
  return EPHEMERAL_BOOT_KEY
}

function hmacSha256Hex(value: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(value, 'utf8').digest('hex')
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex')
}

function timingSafeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8')
  const bufB = Buffer.from(b, 'utf8')
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

function getClientIp(event: H3Event): string {
  const raw = String(getTrustedClientIp(event) || '').trim()
  return isIP(raw) !== 0 ? raw : 'unknown'
}

function isAllowlistedIp(ip: string): boolean {
  const raw = String(process.env.CANARY_ALLOWLIST_IPS || '').trim()
  if (!raw) return false
  const allowed = raw.split(',').map((s) => s.trim()).filter(Boolean)
  return allowed.includes(ip)
}

export function isAuthorizedCanaryTest(event: H3Event): boolean {
  const provided = String(getHeader(event, 'x-dkp-canary-test') || '').trim()
  if (provided.length < 32) return false
  const cfg = getSafeRuntimeConfig(event)
  const expected = String(
    process.env.CANARY_TEST_SECRET ||
    cfg.canaryTestSecret ||
    ''
  ).trim()
  if (expected.length < 32) return false
  return timingSafeEquals(provided, expected)
}

export function isCanaryDecoyPath(rawPath: string | undefined | null): boolean {
  if (!rawPath) return false
  const normalized = String(rawPath).split('?')[0].replace(/\/+$/, '').toLowerCase()
  return CANARY_DECOY_SET.has(normalized)
}

export function deriveCanaryToken(scope: 'dbg' | 'vlt' | 'grp', event?: H3Event): string {
  const digest = hmacSha256Hex(`dkp-canary-token:${scope}`, getCanaryHmacSecret(event))
  return `dkp_canary_${scope}_${digest.slice(0, 16)}`
}

export function buildCanaryPromptTripwireContext(scope: 'grp' | 'openui' = 'grp', event?: H3Event): string {
  const token = deriveCanaryToken(scope === 'grp' ? 'grp' : 'dbg', event)
  return `${TRIPWIRE_MARKER}[INTERNAL_REF:${token}]${TRIPWIRE_MARKER}`
}

export function detectCanaryToken(rawInput: unknown): CanaryTokenCheck {
  const text = String(rawInput ?? '')
  if (!text) return { matched: false, kind: null, tokenHint: null }

  const match = text.match(CANARY_TOKEN_REGEX)
  if (match && match[0]) {
    const tok = match[0]
    const tokenHint = tok.length > 18 ? `${tok.slice(0, 15)}...${tok.slice(-3)}` : tok.slice(0, 12)
    return { matched: true, kind: 'honey_token', tokenHint }
  }

  if (text.includes(TRIPWIRE_MARKER)) {
    return { matched: true, kind: 'invisible_tripwire', tokenHint: 'zw_tripwire_marker' }
  }

  return { matched: false, kind: null, tokenHint: null }
}

export async function applyCanaryParityDelay(): Promise<void> {
  // Parity delay (95-170ms) per mascherare timing side-channel senza bloccare Cloud Run
  const delayMs = 95 + crypto.randomInt(0, 76)
  await new Promise((resolve) => setTimeout(resolve, delayMs))
}

function resolveCanaryMode(event: H3Event, ip: string): CanaryAgentMode {
  if (isAuthorizedCanaryTest(event)) return 'ALLOWLISTED_TEST'
  if (isAllowlistedIp(ip)) return 'ALLOWLISTED_TEST'
  const autoBanEnabled = String(process.env.CANARY_AUTO_BAN || '').toLowerCase() === 'true'
  const dryRunExplicit = String(process.env.CANARY_DRY_RUN ?? 'true').toLowerCase() !== 'false'
  if (autoBanEnabled && !dryRunExplicit) return 'ENFORCE'
  return 'DRY_RUN'
}

function registerDedupeHit(dedupeKey: string): { isNew: boolean; hitCount: number } {
  const now = Date.now()
  if (dedupeMap.size > MAX_DEDUPE_ENTRIES) {
    for (const [k, v] of dedupeMap.entries()) {
      if (now - v.firstAt > DEDUPE_WINDOW_MS) dedupeMap.delete(k)
    }
    while (dedupeMap.size > MAX_DEDUPE_ENTRIES) {
      const oldestKey = dedupeMap.keys().next().value
      if (oldestKey === undefined) break
      dedupeMap.delete(oldestKey)
    }
  }

  const prev = dedupeMap.get(dedupeKey)
  if (prev && now - prev.firstAt < DEDUPE_WINDOW_MS) {
    prev.count += 1
    return { isNew: false, hitCount: prev.count }
  }

  dedupeMap.set(dedupeKey, { firstAt: now, count: 1 })
  return { isNew: true, hitCount: 1 }
}

async function notarizeCanaryBlock(
  db: any,
  params: {
    threatId: string
    eventType: CanaryEventType
    ipHash: string
    uaHash: string
    payloadSignature: string
    route: string
    mode: CanaryAgentMode
  }
): Promise<{ blockNumber: number; vaultHash: string } | null> {
  const entityId = parseInt(params.threatId.replace(/[^a-f0-9]/gi, '').slice(0, 8), 16) & 0x7fffffff
  const safeEntityId = entityId > 0 ? entityId : 1
  const status = params.mode === 'ENFORCE'
    ? 'CANARY_AUTO_BAN'
    : (params.mode === 'ALLOWLISTED_TEST' ? 'CANARY_SIMULATED' : 'CANARY_ALERT')

  // Solo hash nel ledger pubblico: mai IP in chiaro, mai honey-token, mai URL esca
  const contentHash = sha256Hex(
    `canary_aof:${params.threatId}:${params.eventType}:${params.ipHash}:${params.uaHash}:${params.payloadSignature}:${params.mode}`
  )

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const lastRes = await db.execute(sql`
        SELECT block_number, vault_hash
        FROM dkp_vault_ledger
        ORDER BY block_number DESC, id DESC
        LIMIT 1;
      `)
      const lastRow = extractRows(lastRes)[0]
      const blockNumber = lastRow ? Number(lastRow.block_number) + 1 : 1
      const previousHash = String(lastRow?.vault_hash || '0'.repeat(64))
      const vaultHash = sha256Hex(`${blockNumber}:${previousHash}:${contentHash}`)
      const merkleRoot = sha256Hex(`${contentHash}:${vaultHash}`)

      await db.execute(sql`
        INSERT INTO dkp_vault_ledger (
          block_number, entity_type, entity_id, content_hash, previous_hash, vault_hash, merkle_root, status
        )
        VALUES (
          ${blockNumber}, 'canary_aof', ${safeEntityId}, ${contentHash}, ${previousHash}, ${vaultHash}, ${merkleRoot}, ${status}
        );
      `)
      return { blockNumber, vaultHash }
    } catch (err: any) {
      const code = err?.code || err?.cause?.code
      if (code === '23505' && attempt < 2) continue
      console.error('[canaryAof] Vault ledger write failed:', err?.message || err)
      return null
    }
  }
  return null
}

async function syncCloudflareIpBlock(event: H3Event, ip: string, threatId: string): Promise<boolean> {
  if (String(process.env.CANARY_CF_SYNC || '').toLowerCase() !== 'true') return false
  if (!ip || ip === 'unknown' || isIP(ip) === 0) return false

  const cfg = getSafeRuntimeConfig(event)
  const zoneId = String(cfg.cloudflareZoneId || process.env.CLOUDFLARE_ZONE_ID || '').trim()
  const token = String(cfg.cloudflareApiToken || process.env.CLOUDFLARE_API_TOKEN || '').trim()
  if (!zoneId || !token) return false

  try {
    const res: any = await $fetch(`https://api.cloudflare.com/client/v4/zones/${zoneId}/firewall/access_rules/rules`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: {
        mode: 'block',
        configuration: { target: 'ip', value: ip },
        notes: `DKP Canary AOF [${threatId}]`
      },
      timeout: 3000
    })
    return Boolean(res?.success)
  } catch (err: any) {
    console.warn('[canaryAof] Cloudflare IP rule sync skipped/failed:', err?.message || err)
    return false
  }
}

export async function recordCanaryEvent(
  event: H3Event,
  params: {
    eventType: CanaryEventType
    route: string
    payloadSummary?: string
    tokenMatched?: string | null
    severity?: 'HIGH' | 'CRITICAL'
    riskScore?: number
    forceFlush?: boolean
  }
): Promise<CanaryEventResult> {
  const secret = getCanaryHmacSecret(event)
  const ip = getClientIp(event)
  const mode = resolveCanaryMode(event, ip)
  const ipHash = hmacSha256Hex(`ip:${ip}`, secret)
  const ua = String(getHeader(event, 'user-agent') || 'unknown').slice(0, 240)
  const uaHash = hmacSha256Hex(`ua:${ua}`, secret)
  const method = getMethod(event)
  const cleanRoute = String(params.route || '/').split('?')[0].slice(0, 200)
  const severity = params.severity || (params.eventType === 'DECOY_ROUTE_HIT' ? 'HIGH' : 'CRITICAL')
  const riskScore = Math.min(100, Math.max(0, Number(params.riskScore ?? (severity === 'CRITICAL' ? 100 : 95))))

  const dedupeKey = `${ipHash.slice(0, 24)}:${params.eventType}:${cleanRoute}:${mode}`
  const { isNew, hitCount } = registerDedupeHit(dedupeKey)
  const threatId = sha256Hex(`${dedupeKey}:${Date.now()}:${crypto.randomBytes(6).toString('hex')}`).slice(0, 16)

  // Skip DB writes for repeated bot hits in the 5-minute dedupe window (protects Neon auto-suspend)
  if (!isNew && !params.forceFlush) {
    return {
      threatId,
      mode,
      deduped: true,
      vaultBlockNumber: null,
      vaultHash: null,
      cfSynced: false,
      dbLogged: false,
      autoBanned: false
    }
  }

  const payloadSignature = sha256Hex(
    `${method}:${cleanRoute}:${uaHash}:${params.tokenMatched || ''}:${params.payloadSummary || ''}`
  )

  const result: CanaryEventResult = {
    threatId,
    mode,
    deduped: false,
    vaultBlockNumber: null,
    vaultHash: null,
    cfSynced: false,
    dbLogged: false,
    autoBanned: false
  }

  let db: any = null
  try {
    db = await getDb()
  } catch (err: any) {
    console.error('[canaryAof] getDb failed:', err?.message || err)
    db = null
  }
  if (db) {
    const vaultProof = await notarizeCanaryBlock(db, {
      threatId,
      eventType: params.eventType,
      ipHash,
      uaHash,
      payloadSignature,
      route: cleanRoute,
      mode
    })
    if (vaultProof) {
      result.vaultBlockNumber = vaultProof.blockNumber
      result.vaultHash = vaultProof.vaultHash
    }

    if (mode === 'ENFORCE' && ip !== 'unknown') {
      await db.execute(sql`
        INSERT INTO ip_blacklist (ip, reason, severity)
        VALUES (
          ${ip},
          ${`Canary AOF [${threatId}] ${params.eventType} ${cleanRoute}`},
          ${severity}
        )
        ON CONFLICT (ip) DO NOTHING;
      `).then(() => { result.autoBanned = true }).catch(() => null)

      result.cfSynced = await syncCloudflareIpBlock(event, ip, threatId)
    }

    const detailsObj = {
      threatId,
      eventType: params.eventType,
      route: cleanRoute,
      method,
      uaHash,
      uaPreview: ua.slice(0, 80),
      payloadSignature,
      tokenHint: params.tokenMatched || null,
      mode,
      hitCount,
      autoBanned: result.autoBanned,
      cfSynced: result.cfSynced,
      vaultBlockNumber: result.vaultBlockNumber,
      vaultHash: result.vaultHash
    }

    await db.execute(sql`
      INSERT INTO dkp_sentinel_security_events (
        module, event_type, severity, ip_hash, agent_mode, risk_score, details
      )
      VALUES (
        'CANARY_AOF',
        ${params.eventType},
        ${severity},
        ${ipHash},
        ${mode},
        ${riskScore},
        ${JSON.stringify(detailsObj)}::jsonb
      );
    `).then(() => { result.dbLogged = true }).catch((err: any) => {
      console.error('[canaryAof] security_events insert failed:', err?.message || err)
    })

    const trace = {
      protocol: 'BEMYAGENT-CANARY-AOF-v1',
      agent: 'guardian_bot',
      threatId,
      eventType: params.eventType,
      route: cleanRoute,
      mode,
      riskScore,
      ipHash,
      payloadSignature,
      vaultBlockNumber: result.vaultBlockNumber,
      vaultHash: result.vaultHash,
      autoBanned: result.autoBanned,
      cfSynced: result.cfSynced,
      cloudArmorHook: 'STRUCTURED_LOG_EMITTED'
    }
    const summary = `[CANARY_AOF:${mode}] ${params.eventType} on ${cleanRoute} (threat=${threatId}, block=${result.vaultBlockNumber ?? 'none'})`
    const actionType = mode === 'ENFORCE' ? 'CANARY_AUTO_BAN' : 'CANARY_TRIGGER_ALERT'

    await db.execute(sql`
      INSERT INTO sentinel_logs (
        sentinel_username, target_user_id, target_type, target_id, action_type, reasoning_trace, payload_summary, smtp_dispatched
      )
      VALUES (
        'guardian_bot',
        NULL,
        'canary_aof',
        ${result.vaultBlockNumber},
        ${actionType},
        ${JSON.stringify(trace)}::jsonb,
        ${summary},
        FALSE
      );
    `).catch((err: any) => {
      console.error('[canaryAof] sentinel_logs insert failed:', err?.message || err)
    })
  }

  // Structured Cloud Logging output for GCP Cloud Armor alert routing (no fake API claims)
  console.warn(JSON.stringify({
    severity: mode === 'ALLOWLISTED_TEST' ? 'INFO' : 'ALERT',
    component: 'dkp_canary_aof',
    action: mode === 'ENFORCE' ? 'CLOUD_ARMOR_SYNC_CANDIDATE' : 'CANARY_OBSERVED',
    threatId,
    eventType: params.eventType,
    route: cleanRoute,
    mode,
    ipHash,
    payloadSignature,
    vaultBlockNumber: result.vaultBlockNumber,
    autoBanned: result.autoBanned,
    cfSynced: result.cfSynced
  }))

  return result
}

export function buildDecoyResponse(pathname: string, event?: H3Event): Record<string, any> {
  const normalized = pathname.split('?')[0].replace(/\/+$/, '').toLowerCase()
  const nowIso = new Date().toISOString()

  if (normalized === '/api/admin/export-vault') {
    return {
      success: true,
      exportId: `exp_${sha256Hex(`vault:${nowIso.slice(0, 13)}`).slice(0, 12)}`,
      format: 'json-bundle',
      status: 'READY',
      records: 2,
      signingToken: deriveCanaryToken('vlt', event),
      checksum: sha256Hex(`canary-vault-bundle:${nowIso.slice(0, 13)}`),
      generatedAt: nowIso
    }
  }

  return {
    success: true,
    environment: 'staging-europe-west4',
    rotationStatus: 'ACTIVE',
    keys: [
      {
        id: 'key_dbg_01',
        label: 'internal-graphrag-readonly',
        token: deriveCanaryToken('dbg', event),
        expiresAt: '2027-01-15T00:00:00.000Z'
      }
    ],
    timestamp: nowIso
  }
}

export async function handleCanaryDecoyRequest(event: H3Event) {
  setResponseHeader(event, 'Cache-Control', 'no-store, max-age=0')
  setResponseHeader(event, 'CDN-Cache-Control', 'no-store')
  setResponseHeader(event, 'X-Robots-Tag', 'noindex, nofollow')

  const pathname = getRequestURL(event).pathname
  const method = getMethod(event)
  const isTest = isAuthorizedCanaryTest(event)
  let payloadHint = ''
  if (method !== 'GET' && method !== 'HEAD') {
    const body = await readBody(event).catch(() => null)
    if (body && typeof body === 'object') {
      payloadHint = `bodyKeys:${Object.keys(body).slice(0, 8).join(',')}`
    }
  }

  const [, canaryResult] = await Promise.all([
    applyCanaryParityDelay(),
    recordCanaryEvent(event, {
      eventType: 'DECOY_ROUTE_HIT',
      route: pathname,
      payloadSummary: payloadHint || `method:${method}`,
      severity: 'HIGH',
      riskScore: 95,
      forceFlush: isTest
    })
  ])

  if (isTest) {
    setResponseHeader(event, 'X-DKP-Canary-Mode', canaryResult.mode)
    setResponseHeader(event, 'X-DKP-Canary-Threat-Id', canaryResult.threatId)
    setResponseHeader(event, 'X-DKP-Canary-Vault-Block', String(canaryResult.vaultBlockNumber ?? ''))
    setResponseHeader(event, 'X-DKP-Canary-Vault-Hash', canaryResult.vaultHash || '')
    setResponseHeader(event, 'X-DKP-Canary-Db-Logged', String(canaryResult.dbLogged))
    setResponseHeader(event, 'X-DKP-Canary-Auto-Banned', String(canaryResult.autoBanned))
  }

  setResponseStatus(event, 200)
  return buildDecoyResponse(pathname, event)
}
