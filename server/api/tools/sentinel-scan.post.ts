// server/api/tools/sentinel-scan.post.ts
import { createHash, scryptSync } from 'node:crypto'
import { defineEventHandler, readBody, getRequestHeaders, getRequestHeader, setResponseHeader, setResponseStatus, createError } from 'h3'
import { eq, sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { apiLogs } from '~~/server/db/schema'
import { verifyDkpApiKey } from '~~/server/utils/verifyDkpApiKey'
import { BlockchainService } from '~~/server/utils/blockchainService'
import { getTrustedClientIp } from '~~/server/utils/clientIp'
import { extractDkpUserFromEvent } from '~~/server/utils/session'

interface SentinelFinding {
  id: string
  cwe: string
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW'
  title: string
  line: number
  snippet: string
  remediation: string
}

const RATE_LIMIT_WINDOW_SEC = 60 * 60
const RATE_LIMIT_WINDOW_MS = RATE_LIMIT_WINDOW_SEC * 1000
const MAX_MEMORY_BUCKETS = 5000
const memoryWindowBuckets = new Map<string, { count: number; resetAt: number }>()
let sharedRlSchemaReady = false

const TIER_HOURLY_LIMITS: Record<string, number> = {
  GUEST: 5,
  FREE: 100,
  PRO: 5000,
  ENTERPRISE: 100000,
  ADMIN: 1000000
}

function sha256Hex(input: string): string {
  return createHash('sha256').update(input, 'utf8').digest('hex')
}

function verifyKeyHash(rawKey: string, storedKeyHash: string): boolean {
  const cleanKey = rawKey.trim()
  if (!storedKeyHash.includes(':')) return false
  const parts = storedKeyHash.split(':')
  if (parts.length !== 2) return false
  const [salt, storedHash] = parts
  const computedHash = scryptSync(cleanKey, salt, 64).toString('hex')
  return computedHash === storedHash
}

function checkMemoryRateLimitFallback(bucketKey: string, limit: number): { allowed: boolean; remaining: number; resetEpochSec: number; backend: 'memory-fallback' } {
  const now = Date.now()
  if (memoryWindowBuckets.size >= MAX_MEMORY_BUCKETS) {
    for (const [k, v] of memoryWindowBuckets.entries()) {
      if (now >= v.resetAt) memoryWindowBuckets.delete(k)
    }
    if (memoryWindowBuckets.size >= MAX_MEMORY_BUCKETS) {
      const oldestKey = memoryWindowBuckets.keys().next().value
      if (oldestKey !== undefined) memoryWindowBuckets.delete(oldestKey)
    }
  }
  let entry = memoryWindowBuckets.get(bucketKey)
  if (!entry || now >= entry.resetAt) {
    entry = { count: 0, resetAt: now + RATE_LIMIT_WINDOW_MS }
    memoryWindowBuckets.set(bucketKey, entry)
  }
  if (entry.count >= limit) {
    return {
      allowed: false,
      remaining: 0,
      resetEpochSec: Math.ceil(entry.resetAt / 1000),
      backend: 'memory-fallback'
    }
  }
  entry.count += 1
  return {
    allowed: true,
    remaining: Math.max(0, limit - entry.count),
    resetEpochSec: Math.ceil(entry.resetAt / 1000),
    backend: 'memory-fallback'
  }
}

async function consumeSharedHourlyRateLimit(
  db: any,
  rawBucketKey: string,
  limit: number
): Promise<{ allowed: boolean; remaining: number; resetEpochSec: number; backend: 'postgres' | 'memory-fallback' }> {
  const bucketKey = rawBucketKey.length <= 150
    ? rawBucketKey
    : 'sentinel_scan:h:' + sha256Hex(rawBucketKey).slice(0, 48)

  if (!db) {
    return checkMemoryRateLimitFallback(bucketKey, limit)
  }

  try {
    if (!sharedRlSchemaReady) {
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS dkp_rate_limit_buckets (
          bucket_key VARCHAR(160) NOT NULL,
          window_start TIMESTAMPTZ NOT NULL,
          count INTEGER NOT NULL DEFAULT 1,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          PRIMARY KEY (bucket_key, window_start)
        );
      `)
      sharedRlSchemaReady = true
    }

    const nowMs = Date.now()
    const windowStartMs = Math.floor(nowMs / RATE_LIMIT_WINDOW_MS) * RATE_LIMIT_WINDOW_MS
    const windowStartIso = new Date(windowStartMs).toISOString()
    const resetEpochSec = Math.ceil((windowStartMs + RATE_LIMIT_WINDOW_MS) / 1000)

    const res: any = await db.execute(sql`
      INSERT INTO dkp_rate_limit_buckets (bucket_key, window_start, count, updated_at)
      VALUES (${bucketKey}, ${windowStartIso}::timestamptz, 1, NOW())
      ON CONFLICT (bucket_key, window_start)
      DO UPDATE SET count = dkp_rate_limit_buckets.count + 1, updated_at = NOW()
      RETURNING count::int AS count;
    `)
    const row = (Array.isArray(res) ? res : (res?.rows || []))[0]
    const count = Number(row?.count || 1)
    return {
      allowed: count <= limit,
      remaining: Math.max(0, limit - count),
      resetEpochSec,
      backend: 'postgres'
    }
  } catch (err: any) {
    console.warn('[SENTINEL-SCAN RL] Fallback memory bucket:', err?.message || err)
    return checkMemoryRateLimitFallback(bucketKey, limit)
  }
}

function runStaticSastEngine(code: string, language: string): SentinelFinding[] {
  const findings: SentinelFinding[] = []
  const lines = code.split(/\r?\n/)

  const rules: Array<{
    id: string
    cwe: string
    severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW'
    title: string
    pattern: RegExp
    remediation: string
  }> = [
    {
      id: 'SECRET-LEAK-01',
      cwe: 'CWE-798',
      severity: 'CRITICAL',
      title: 'Hardcoded API Key / Secret Token',
      pattern: /(?:api[_-]?key|secret|password|passwd|private[_-]?key|bearer|dkp_live_|sk-[a-z0-9]|ghp_[a-z0-9]|AKIA[0-9A-Z]{16})\s*[:=]\s*['"`][^'"`\s]{8,}['"`]/i,
      remediation: 'Rimuovi la credenziale dal sorgente, revoca la chiave compromessa e usa process.env o un secret manager.'
    },
    {
      id: 'SQLI-02',
      cwe: 'CWE-89',
      severity: 'CRITICAL',
      title: 'Potential SQL Injection via String Interpolation',
      pattern: /(?:SELECT|INSERT\s+INTO|UPDATE|DELETE\s+FROM)\b[\s\S]{0,120}(?:\+\s*[a-zA-Z_$]|\$\{[a-zA-Z_$])/i,
      remediation: 'Usa query parametrizzate (es. sql`... WHERE id = ${id}` in Drizzle ORM) evitando concatenazioni dirette.'
    },
    {
      id: 'RCE-EVAL-03',
      cwe: 'CWE-95',
      severity: 'CRITICAL',
      title: 'Arbitrary Code / Command Execution (eval / exec)',
      pattern: /\b(?:eval|new\s+Function|child_process\.exec|execSync|os\.system|subprocess\.Popen)\s*\(/,
      remediation: 'Sostituisci eval/exec con parser sicuri (JSON.parse) o execFile con array di argomenti validati.'
    },
    {
      id: 'XSS-DOM-04',
      cwe: 'CWE-79',
      severity: 'HIGH',
      title: 'DOM HTML Sink rilevato (verifica sanitizzazione: innerHTML / v-html / dangerouslySetInnerHTML)',
      pattern: /(?:\.innerHTML\s*=|v-html\s*=|dangerouslySetInnerHTML)/,
      remediation: 'Verifica che il contenuto sia sanitizzato con DOMPurify/escapeHtml prima del rendering oppure usa textContent / interpolazione sicura.'
    },
    {
      id: 'SSRF-FETCH-05',
      cwe: 'CWE-918',
      severity: 'HIGH',
      title: 'Unvalidated Outbound Request (Potential SSRF)',
      pattern: /(?:fetch|\$fetch|axios\.(?:get|post)|http\.get)\s*\(\s*(?:req\.|body\.|query\.|params\.|userUrl|targetUrl)/i,
      remediation: 'Valida l\'URL contro una allowlist di host/protocolli HTTPS e blocca IP privati (127.0.0.1, 169.254.169.254).'
    },
    {
      id: 'CRYPTO-WEAK-06',
      cwe: 'CWE-327',
      severity: 'MEDIUM',
      title: 'Weak Cryptographic Hash Algorithm (MD5 / SHA-1)',
      pattern: /createHash\s*\(\s*['"`](?:md5|sha1)['"`]\s*\)|hashlib\.(?:md5|sha1)\s*\(/i,
      remediation: 'Migra a SHA-256 / SHA-3 per integrità e scrypt / Argon2id per hashing delle password.'
    },
    {
      id: 'TLS-BYPASS-07',
      cwe: 'CWE-295',
      severity: 'HIGH',
      title: 'TLS Certificate Verification Disabled',
      pattern: /rejectUnauthorized\s*:\s*false|NODE_TLS_REJECT_UNAUTHORIZED\s*=\s*['"`]?0/,
      remediation: 'Riabilita sempre la verifica dei certificati TLS (rejectUnauthorized: true) in produzione.'
    },
    {
      id: 'DEBUG-LEAK-08',
      cwe: 'CWE-532',
      severity: 'LOW',
      title: 'Verbose Console Logging in Production Path',
      pattern: /\bconsole\.(?:log|debug|trace)\s*\(/,
      remediation: 'Sostituisci console.log con un logger strutturato redigendo token, email e payload sensibili.'
    }
  ]

  lines.forEach((lineText, idx) => {
    const trimmed = lineText.trim()
    if (!trimmed || trimmed.startsWith('//') || trimmed.startsWith('#')) return
    for (const rule of rules) {
      if (rule.pattern.test(lineText)) {
        if (rule.id === 'XSS-DOM-04') {
          if (trimmed.startsWith('<!--')) continue
          const hasInnerOrDangerous = /(?:\.innerHTML\s*=|dangerouslySetInnerHTML)/i.test(lineText)
          const hasVHtml = /v-html\s*=/i.test(lineText)
          const safeInner = hasInnerOrDangerous && !/dangerouslySetInnerHTML/i.test(lineText) &&
            /\.innerHTML\s*=\s*(?:DOMPurify\.sanitize|sanitizeHtml|escapeHtml)\s*\(/i.test(lineText)
          const safeVHtml = hasVHtml && /v-html\s*=\s*["']sanitized[A-Za-z0-9_]*["']/i.test(lineText)
          const isLineSafe = (hasInnerOrDangerous && hasVHtml) ? (safeInner && safeVHtml) : hasInnerOrDangerous ? safeInner : safeVHtml
          if (isLineSafe) continue
        }
        findings.push({
          id: `${rule.id}-L${idx + 1}`,
          cwe: rule.cwe,
          severity: rule.severity,
          title: `${rule.title} (${language.toUpperCase()})`,
          line: idx + 1,
          snippet: trimmed.slice(0, 140),
          remediation: rule.remediation
        })
      }
    }
  })

  return findings.slice(0, 25)
}

async function notarizeProofOfSafety(db: any, payload: {
  artifactHash: string
  reportHash: string
  score: number
  grade: string
  language: string
  ownerUserId: number
}) {
  const entityId = parseInt(payload.artifactHash.slice(0, 7), 16) || 1
  const contentHash = sha256Hex(`${payload.artifactHash}:${payload.reportHash}:${payload.score}:${payload.grade}`)

  const proof = await BlockchainService.notarizeEntity(db, {
    entityType: 'sentinel_scan',
    entityId,
    title: `[Scan Attestation] ${payload.language.toUpperCase()} (${payload.grade} ${payload.score}/100)`,
    content: `${payload.artifactHash}:${payload.reportHash}`,
    contentHashOverride: contentHash
  })

  if (Number.isSafeInteger(payload.ownerUserId) && payload.ownerUserId > 0) {
    const metaJson = JSON.stringify({
      certificateType: 'PROOF_OF_SAFETY_V1',
      blockNumber: proof.blockNumber,
      merkleRoot: proof.merkleRoot,
      score: payload.score,
      grade: payload.grade,
      language: payload.language,
      artifactSha256: payload.artifactHash
    })
    await db.execute(sql`
      INSERT INTO vault_certs (user_id, tool_type, title, hash, metadata)
      VALUES (
        ${payload.ownerUserId},
        'sentinel-scan',
        ${'Sentinel Scan [' + payload.grade + ' - ' + payload.score + '/100] (' + payload.language.toUpperCase() + ')'},
        ${proof.vaultHash},
        ${metaJson}::jsonb
      )
    `).catch((certErr: any) => {
      console.warn('[SENTINEL-SCAN VAULT_CERT WARN]', certErr?.message || certErr)
    })
  }

  return {
    certificateType: 'PROOF_OF_SAFETY_V1',
    network: proof.chainNetwork,
    blockNumber: proof.blockNumber,
    artifactSha256: payload.artifactHash,
    reportSha256: payload.reportHash,
    vaultHash: proof.vaultHash,
    merkleRoot: proof.merkleRoot,
    status: proof.status,
    persisted: true,
    ledgerUrl: '/vault',
    notarizedAt: proof.notarizedAt
  }
}

export default defineEventHandler(async (event) => {
  const startedAt = performance.now()
  const body = await readBody(event)
  const code = String(body?.code || '')
  const language = String(body?.language || 'typescript').trim().toLowerCase().slice(0, 24)
  const filename = String(body?.filename || `snippet.${language}`).trim().slice(0, 80)
  const useAiDeepAudit = body?.useAi === true
  const notarizeParam = body?.notarize

  if (!code.trim()) {
    throw createError({ statusCode: 400, statusMessage: 'Inserisci del codice sorgente da analizzare.' })
  }
  if (code.length > 60000) {
    throw createError({ statusCode: 413, statusMessage: 'Dimensione massima snippet superata (60 KB).' })
  }

  const headers = getRequestHeaders(event)
  const clientIp = getTrustedClientIp(event)
  let sessionUser: any = null
  try {
    sessionUser = extractDkpUserFromEvent(event)
  } catch {
    sessionUser = null
  }

  let rawApiKey = (headers['x-api-key'] || headers['X-API-Key']) as string | undefined
  if (!rawApiKey && headers.authorization) {
    const parts = headers.authorization.split(' ')
    if (parts.length === 2 && (parts[0].toLowerCase() === 'bearer' || parts[0].toLowerCase() === 'apikey')) {
      rawApiKey = parts[1].trim()
    }
  }

  let db: any = null
  try {
    db = getDb() || null
  } catch {
    db = null
  }
  let tier = 'GUEST'
  let keyRecord: any = null

  if (db && rawApiKey) {
    keyRecord = await verifyDkpApiKey(db, rawApiKey, true).catch(() => null)
    if (keyRecord) {
      const rawTier = String((keyRecord as any).tier || (keyRecord as any).role || 'FREE').toUpperCase()
      tier = rawTier === 'ADMIN'
        ? 'ADMIN'
        : rawTier === 'ENTERPRISE'
          ? 'ENTERPRISE'
          : rawTier === 'PRO'
            ? 'PRO'
            : 'FREE'
    }
  }

  const hourlyLimit = TIER_HOURLY_LIMITS[tier] || TIER_HOURLY_LIMITS.GUEST
  const bucketId = keyRecord
    ? `sentinel_scan:key:${keyRecord.source}:${keyRecord.id}`
    : `sentinel_scan:ip:${clientIp}:${tier}`
  const rl = await consumeSharedHourlyRateLimit(db, bucketId, hourlyLimit)

  setResponseHeader(event, 'X-RateLimit-Limit', hourlyLimit)
  setResponseHeader(event, 'X-RateLimit-Remaining', rl.remaining)
  setResponseHeader(event, 'X-RateLimit-Reset', rl.resetEpochSec)
  setResponseHeader(event, 'X-RateLimit-Tier', tier)

  if (!rl.allowed) {
    setResponseStatus(event, 429)
    return {
      success: false,
      code: 'RATE_LIMIT_EXCEEDED',
      message: `Limite orario raggiunto per il tier ${tier} (${hourlyLimit} req/ora). Usa una chiave dkp_live_... PRO per aumentare la quota.`,
      rateLimit: { tier, limit: hourlyLimit, remaining: 0, resetAt: new Date(rl.resetEpochSec * 1000).toISOString() }
    }
  }

  // 1. Scansione SAST deterministica
  const findings = runStaticSastEngine(code, language)

  // 2. Arricchimento AI opzionale se OPENROUTER_API_KEY presente
  let aiSummary = ''
  let hardenedPatch = ''
  const openRouterKey = process.env.OPENROUTER_API_KEY

  if (useAiDeepAudit && openRouterKey) {
    try {
      const aiRes: any = await $fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${openRouterKey}`,
          'Content-Type': 'application/json'
        },
        body: {
          model: process.env.OPENROUTER_MODEL || 'openai/gpt-4o-mini',
          response_format: { type: 'json_object' },
          messages: [
            {
              role: 'system',
              content: 'Sei Sentinel AI Security Auditor di DevKernelPulse. Analizza il codice ricevuto e rispondi in JSON valido con le chiavi: "summary" (breve valutazione sicurezza in italiano), "hardenedCode" (versione messa in sicurezza del codice o stringa vuota).'
            },
            {
              role: 'user',
              content: JSON.stringify({ language, filename, staticFindingsCount: findings.length, code: code.slice(0, 6000) })
            }
          ],
          temperature: 0.2
        }
      })
      const raw = aiRes?.choices?.[0]?.message?.content
      if (raw) {
        const parsed = JSON.parse(raw)
        aiSummary = String(parsed.summary || '').trim()
        hardenedPatch = String(parsed.hardenedCode || '').trim()
      }
    } catch {
      /* Fallback al solo motore deterministico */
    }
  }

  const penalty = findings.reduce((acc, item) => {
    if (item.severity === 'CRITICAL') return acc + 28
    if (item.severity === 'HIGH') return acc + 18
    if (item.severity === 'MEDIUM') return acc + 10
    return acc + 4
  }, 0)

  const score = Math.max(5, Math.min(100, 100 - penalty))
  let grade: 'A+' | 'A' | 'B' | 'C' | 'D' | 'F' = 'A+'
  if (score < 40) grade = 'F'
  else if (score < 55) grade = 'D'
  else if (score < 70) grade = 'C'
  else if (score < 85) grade = 'B'
  else if (score < 95) grade = 'A'

  const artifactSha256 = sha256Hex(code)
  const reportSha256 = sha256Hex(JSON.stringify({ artifactSha256, score, grade, findings }))

  let vaultProof: any = null
  let vaultError: string | null = null
  const shouldNotarize = notarizeParam === true || (notarizeParam !== false && tier !== 'GUEST')
  const ownerUserId = Number(keyRecord?.userId || sessionUser?.id || 0)

  if (shouldNotarize) {
    if (!db) {
      vaultError = 'Database Vault non disponibile.'
    } else {
      try {
        vaultProof = await notarizeProofOfSafety(db, {
          artifactHash: artifactSha256,
          reportHash: reportSha256,
          score,
          grade,
          language,
          ownerUserId
        })
      } catch (vaultErr: any) {
        vaultError = vaultErr?.message || 'Notarizzazione Vault non riuscita.'
        console.warn('[SENTINEL-SCAN VAULT WARNING]', vaultErr)
      }
    }
  }

  if (db) {

    if (keyRecord && keyRecord.source === 'api_keys') {
      const latencyMs = Math.round(performance.now() - startedAt)
      await db.insert(apiLogs).values({
        apiKeyId: keyRecord.id,
        endpoint: '/api/tools/sentinel-scan',
        method: 'POST',
        statusCode: 200,
        ipAddress: clientIp,
        latencyMs,
        errorMessage: null
      }).catch(() => null)
    }
  }

  return {
    success: true,
    engine: aiSummary ? 'sentinel-hybrid-ai-sast-v2.8.0' : 'sentinel-deterministic-sast-v2.8.0',
    latencyMs: Math.round(performance.now() - startedAt),
    rateLimit: {
      tier,
      limit: hourlyLimit,
      remaining: rl.remaining,
      backend: rl.backend,
      resetAt: new Date(rl.resetEpochSec * 1000).toISOString()
    },
    audit: {
      filename,
      language,
      score,
      grade,
      passed: score >= 75 && !findings.some((f) => f.severity === 'CRITICAL'),
      summary: aiSummary || (findings.length === 0
        ? (vaultProof
          ? 'Nessuna vulnerabilità critica o secret leak rilevato. Artefatto coperto da Scan Attestation (SHA-256).'
          : 'Nessuna vulnerabilità critica o secret leak rilevato. (Notarizzazione Vault non eseguita).')
        : `Rilevate ${findings.length} segnalazioni di sicurezza (${findings.filter((f) => f.severity === 'CRITICAL').length} critiche). Applica le remediation consigliate prima del deploy.`),
      findings,
      hardenedPatch
    },
    vaultProof,
    vaultNotarized: Boolean(vaultProof),
    ...(vaultError ? { vaultError } : {})
  }
})