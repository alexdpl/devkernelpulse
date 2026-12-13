#!/usr/bin/env node
// cli/dkp.mjs — DevKernelPulse Native CLI v2.8.0
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'

const envFile = path.resolve(process.cwd(), '.env')
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i)
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '')
  }
}

const BASE_URL = (process.env.DKP_BASE_URL || 'https://devkernelpulse.org').replace(/\/+$/, '')
const API_KEY = (process.env.DKP_LIVE_API_KEY || process.env.DKP_API_KEY || process.env.CRON_SECRET || '').trim()
const [, , cmd = 'help', arg1, ...rest] = process.argv

async function callApi(endpoint, options = {}) {
  const headers = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    'User-Agent': 'DKP-CLI/2.8.0',
    ...(API_KEY ? { Authorization: `Bearer ${API_KEY}`, 'x-api-key': API_KEY } : {}),
    ...(options.headers || {})
  }
  const res = await fetch(`${BASE_URL}${endpoint}`, { ...options, headers })
  const data = await res.json().catch(() => ({}))
  return { ok: res.ok, status: res.status, data }
}

if (cmd === 'status') {
  const t0 = Date.now()
  const tree = await callApi('/api/nodes/tree')
  console.log(`[DKP CLI v2.8.0] Target: ${BASE_URL}\n  Edge Status : ${tree.ok ? 'ONLINE' : 'ERROR'} (HTTP ${tree.status} • ${Date.now() - t0}ms)`)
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
      body: JSON.stringify({ type: 'show', title: `Show DKP Vault: ${rel} (${digest.slice(0, 12)})`, content: `Notarizzazione SHA-256 via DKP CLI v2.8.0.\nDigest: \`${digest}\``, notarize: true })
    })
    console.log(`  Publish : HTTP ${res.status}`, JSON.stringify(res.data, null, 2))
  }
} else {
  console.log('Uso: node cli/dkp.mjs <status | scan | notarize <file> [--publish]>')
}