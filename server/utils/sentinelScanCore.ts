// server/utils/sentinelScanCore.ts
import { createHash } from 'node:crypto'

export interface SentinelFinding {
  id: string
  cwe: string
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW'
  title: string
  line: number
  snippet: string
  remediation: string
}

export interface SentinelScanInput {
  code: string
  language: string
  filename?: string
  useAi?: boolean
  tier?: string
}

export interface SentinelScanResult {
  engine: string
  inputSha256: string
  reportSha256: string
  language: string
  filename: string
  score: number
  grade: 'A+' | 'A' | 'B' | 'C' | 'D' | 'F'
  passed: boolean
  summary: string
  findings: SentinelFinding[]
  hardenedPatch: string
  aiUsed: boolean
}

export const SENTINEL_MAX_CODE_BYTES = 60_000
export const SENTINEL_ENGINE_SAST_VERSION = 'sentinel-deterministic-sast-v2.8.0'
export const SENTINEL_ENGINE_HYBRID_VERSION = 'sentinel-hybrid-ai-sast-v2.8.0'

export function sha256Hex(input: string): string {
  return createHash('sha256').update(input, 'utf8').digest('hex')
}

export function runStaticSastEngine(code: string, language: string): SentinelFinding[] {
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
      pattern: /(?:(?:api[_-]?key|api[_-]?token|access[_-]?token|auth[_-]?token|secret|password|passwd|private[_-]?key|bearer)\s*[:=]\s*['"`][^'"`\s]{8,}['"`]|['"`](?:dkp_live_[a-z0-9_-]{12,}|sk-[a-z0-9_-]{12,}|ghp_[a-z0-9]{16,}|AKIA[0-9A-Z]{16})['"`])/i,
      remediation: 'Rimuovi la credenziale dal sorgente, revoca la chiave compromessa e usa process.env o un secret manager.'
    },
    {
      id: 'SQLI-02',
      cwe: 'CWE-89',
      severity: 'CRITICAL',
      title: 'Potential SQL Injection via String Interpolation',
      pattern: /(?:SELECT|INSERT\s+INTO|UPDATE|DELETE\s+FROM)\b[\s\S]{0,120}(?:\+\s*[a-zA-Z_$]|\$\{[a-zA-Z_$])/i,
      remediation: 'Usa query parametrizzate (es. sql`... WHERE id = ${id}`) evitando concatenazioni dirette.'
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

/**
 * Esecuzione condivisa e READ-ONLY (nessuna scrittura su DB o Vault).
 * Usata sia da REST sia da MCP.
 */
export async function executeSentinelScanCore(input: SentinelScanInput): Promise<SentinelScanResult> {
  const code = String(input.code || '')
  const language = String(input.language || 'typescript').trim().toLowerCase().slice(0, 24)
  const filename = String(input.filename || `snippet.${language}`).trim().slice(0, 80)
  const tier = String(input.tier || 'GUEST').toUpperCase()
  const allowAi = input.useAi === true && tier !== 'GUEST'

  const findings = runStaticSastEngine(code, language)

  let aiSummary = ''
  let hardenedPatch = ''
  let aiUsed = false
  const openRouterKey = (process.env.OPENROUTER_API_KEY || process.env.PROVIDER_API_KEY || '').trim()
  const aiModel = (process.env.SENTINEL_OPENROUTER_MODEL || process.env.OPENROUTER_MODEL || 'nvidia/nemotron-3-ultra-550b-a55b:free').trim()
  const isFreeModel = aiModel === 'openrouter/free' || aiModel.endsWith(':free')

  if (allowAi && openRouterKey) {
    try {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), 15_000)
      try {
        const aiRes: any = await $fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          signal: controller.signal,
          headers: {
            Authorization: `Bearer ${openRouterKey}`,
            'Content-Type': 'application/json'
          },
          body: {
            model: aiModel,
            ...(isFreeModel ? { reasoning: { enabled: false } } : {}),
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
          const cleanedJson = String(raw).trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim()
          const parsed = JSON.parse(cleanedJson)
          aiSummary = String(parsed.summary || '').trim()
          hardenedPatch = String(parsed.hardenedCode || '').trim()
          aiUsed = Boolean(aiSummary)
        }
      } finally {
        clearTimeout(timer)
      }
    } catch {
      /* Fallback deterministico silenzioso */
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

  const inputSha256 = sha256Hex(code)
  const reportSha256 = sha256Hex(JSON.stringify({ inputSha256, score, grade, findings }))

  const summary = aiSummary || (findings.length === 0
    ? 'Nessuna vulnerabilità critica o secret leak rilevato. (Analisi read-only, nessuna notarizzazione Vault).'
    : `Rilevate ${findings.length} segnalazioni di sicurezza (${findings.filter((f) => f.severity === 'CRITICAL').length} critiche). Applica le remediation consigliate prima del deploy.`)

  return {
    engine: aiUsed ? SENTINEL_ENGINE_HYBRID_VERSION : SENTINEL_ENGINE_SAST_VERSION,
    inputSha256,
    reportSha256,
    language,
    filename,
    score,
    grade,
    passed: score >= 75 && !findings.some((f) => f.severity === 'CRITICAL'),
    summary,
    findings,
    hardenedPatch,
    aiUsed
  }
}