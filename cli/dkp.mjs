#!/usr/bin/env node
// cli/dkp.mjs — DevKernelPulse Native CLI v2.8.2 (hardened)
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'

const DEFAULT_BASE_URL = 'https://devkernelpulse.org'
const DEFAULT_ALLOWED_HOSTS = new Set([
  'devkernelpulse.org',
  'www.devkernelpulse.org',
  'api.devkernelpulse.org'
])
const LOCALHOST_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1'])
const DEFAULT_TIMEOUT_MS = 30_000
// Mai consentire al .env della directory corrente di dirottare host o flag di sicurezza
const BLOCKED_DOTENV_KEYS = new Set([
  'DKP_BASE_URL',
  'DKP_ALLOW_LOCALHOST',
  'DKP_ALLOW_CUSTOM_HOST',
  'DKP_MCP_URL',
  'DKP_MCP_ALLOW_LOCALHOST',
  'DKP_MCP_ALLOW_CUSTOM_HOST'
])

const envFile = path.resolve(process.cwd(), '.env')
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i)
    if (!m) continue
    const key = m[1]
    if (BLOCKED_DOTENV_KEYS.has(key.toUpperCase())) continue
    if (!process.env[key]) {
      process.env[key] = m[2].replace(/^['"]|['"]$/g, '')
    }
  }
}

export function validateBaseUrl(rawUrl, options = {}) {
  const allowLocalhost = Boolean(options.allowLocalhost)
  const allowCustomHost = Boolean(options.allowCustomHost)
  const candidate = String(rawUrl || DEFAULT_BASE_URL).trim()

  let parsed
  try {
    parsed = new URL(candidate)
  } catch {
    throw new Error('DKP_BASE_URL non è un URL valido.')
  }

  if (parsed.username || parsed.password) {
    throw new Error('DKP_BASE_URL non può contenere credenziali incorporate.')
  }

  const hostname = parsed.hostname.toLowerCase()
  const isLocal = LOCALHOST_HOSTS.has(hostname)

  if (parsed.protocol === 'http:') {
    if (!(allowLocalhost && isLocal)) {
      throw new Error('DKP_BASE_URL richiede HTTPS (http consentito solo su localhost con DKP_ALLOW_LOCALHOST=true).')
    }
  } else if (parsed.protocol !== 'https:') {
    throw new Error(`Schema URL non consentito per DKP_BASE_URL: ${parsed.protocol}`)
  }

  const isDefaultHost = DEFAULT_ALLOWED_HOSTS.has(hostname)
  if (!isDefaultHost && !(allowLocalhost && isLocal) && !allowCustomHost) {
    throw new Error(
      `Host non autorizzato per DKP_BASE_URL (${hostname}). Usa un host DevKernelPulse o esporta DKP_ALLOW_CUSTOM_HOST=true.`
    )
  }

  const cleanPath = parsed.pathname.replace(/\/+$/, '')
  return {
    origin: parsed.origin,
    baseUrl: `${parsed.origin}${cleanPath}`,
    redacted: `${parsed.origin}${cleanPath || '/'}`,
    isCustomHost: !isDefaultHost
  }
}

const isDirect = (() => {
  if (!process.argv[1]) return false
  return path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))
})()

if (isDirect) {
  let target
  try {
    target = validateBaseUrl(process.env.DKP_BASE_URL || DEFAULT_BASE_URL, {
      allowLocalhost: String(process.env.DKP_ALLOW_LOCALHOST || '').toLowerCase() === 'true',
      allowCustomHost: String(process.env.DKP_ALLOW_CUSTOM_HOST || '').toLowerCase() === 'true'
    })
  } catch (err) {
    console.error(`[DKP CLI] ERRORE configurazione: ${err?.message || err}`)
    process.exit(1)
  }

  if (target.isCustomHost) {
    console.error(`[DKP CLI] ATTENZIONE: override endpoint attivo -> ${target.redacted}`)
  }

  const parsedTimeout = Number(process.env.DKP_TIMEOUT_MS || DEFAULT_TIMEOUT_MS)
  const timeoutMs = Number.isFinite(parsedTimeout) && parsedTimeout >= 1000 && parsedTimeout <= 120_000
    ? parsedTimeout
    : DEFAULT_TIMEOUT_MS

  const API_KEY = (process.env.DKP_LIVE_API_KEY || process.env.DKP_API_KEY || process.env.CRON_SECRET || '').trim()
  const [, , cmd = 'help', arg1, ...rest] = process.argv

  async function callApi(endpoint, options = {}) {
    const headers = {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'User-Agent': 'DKP-CLI/2.8.2',
      ...(API_KEY ? { Authorization: `Bearer ${API_KEY}`, 'x-api-key': API_KEY } : {}),
      ...(options.headers || {})
    }
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    try {
      const res = await fetch(`${target.baseUrl}${endpoint}`, {
        ...options,
        headers,
        redirect: 'manual',
        signal: controller.signal
      })
      if (res.status >= 300 && res.status < 400) {
        return {
          ok: false,
          status: res.status,
          data: { error: `Redirect HTTP ${res.status} rifiutato per sicurezza.` }
        }
      }
      const data = await res.json().catch(() => ({}))
      return { ok: res.ok, status: res.status, data }
    } catch (err) {
      const isAbort = err?.name === 'AbortError'
      return {
        ok: false,
        status: 0,
        data: { error: isAbort ? 'Timeout richiesta verso DKP API.' : (err?.message || 'Errore di rete.') }
      }
    } finally {
      clearTimeout(timer)
    }
  }

  if (cmd === 'status') {
    const t0 = Date.now()
    const tree = await callApi('/api/nodes/tree')
    console.log(`[DKP CLI v2.8.2] Target: ${target.redacted}\n  Edge Status : ${tree.ok ? 'ONLINE' : 'ERROR'} (HTTP ${tree.status} • ${Date.now() - t0}ms)`)
    if (/^dkp_live_/i.test(API_KEY)) {
      const v = await callApi('/api/tools/verify-key', { method: 'POST', body: JSON.stringify({ apiKey: API_KEY }) })
      console.log(`  API Key     : ${v.data?.valid ? `VALID (${v.data?.key?.role || 'GATEWAY'})` : 'INVALID'}`)
    } else {
      console.log('  API Key     : non impostata (esporta DKP_LIVE_API_KEY per comandi admin)')
    }
  } else if (cmd === 'scan') {
    if (!API_KEY) { console.error('Imposta DKP_LIVE_API_KEY o CRON_SECRET.'); process.exit(1) }
    const res = await callApi('/api/sentinel/cron', { method: 'POST', body: JSON.stringify({ triggerSource: 'dkp-cli-v2.8' }) })
    console.log(`HTTP ${res.status}:`, JSON.stringify(res.data, null, 2))
    if (!res.ok) process.exit(1)
  } else if (cmd === 'notarize' && arg1) {
    const fullPath = path.resolve(process.cwd(), arg1)
    if (!fs.existsSync(fullPath)) { console.error(`File non trovato: ${fullPath}`); process.exit(1) }
    const raw = fs.readFileSync(fullPath)
    const digest = crypto.createHash('sha256').update(raw).digest('hex')
    const rel = path.relative(process.cwd(), fullPath)
    console.log(`[DKP Vault Notary] ${rel}\n  SHA-256 : ${digest}\n  Bytes   : ${raw.length}`)
    if (rest.includes('--publish')) {
      const res = await callApi('/api/pulse/submit', {
        method: 'POST',
        body: JSON.stringify({
          type: 'show',
          title: `Show DKP Vault: ${rel} (${digest.slice(0, 12)})`,
          content: `Notarizzazione SHA-256 via DKP CLI v2.8.2.\nDigest: \`${digest}\``,
          notarize: true
        })
      })
      console.log(`  Publish : HTTP ${res.status}`, JSON.stringify(res.data, null, 2))
      if (!res.ok) process.exit(1)
    }
  } else {
    console.log('Uso: dkp <status | scan | notarize <file> [--publish]> (proxy MCP: dkp-mcp)')
  }
}