#!/usr/bin/env node
// cli/dkp-mcp.mjs — Proxy stdio sottile e hardened verso POST /api/mcp (zero credenziali DB)
import readline from 'node:readline'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const DEFAULT_ENDPOINT = 'https://devkernelpulse.org/api/mcp'
const DEFAULT_ALLOWED_HOSTS = new Set([
  'devkernelpulse.org',
  'www.devkernelpulse.org',
  'api.devkernelpulse.org'
])
const LOCALHOST_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1'])
const DEFAULT_TIMEOUT_MS = 30_000

export function redactEndpointUrl(rawUrl) {
  try {
    const u = new URL(rawUrl)
    return `${u.origin}${u.pathname}`
  } catch {
    return '[invalid-url]'
  }
}

export function validateMcpEndpointUrl(rawUrl, options = {}) {
  const allowLocalhost = Boolean(options.allowLocalhost)
  const allowCustomHost = Boolean(options.allowCustomHost)
  const candidate = String(rawUrl || DEFAULT_ENDPOINT).trim()

  let parsed
  try {
    parsed = new URL(candidate)
  } catch {
    throw new Error('DKP_MCP_URL non è un URL valido.')
  }

  if (parsed.username || parsed.password) {
    throw new Error('DKP_MCP_URL non può contenere credenziali incorporate.')
  }

  const hostname = parsed.hostname.toLowerCase()
  const isLocal = LOCALHOST_HOSTS.has(hostname)

  if (parsed.protocol === 'http:') {
    if (!(allowLocalhost && isLocal)) {
      throw new Error('DKP_MCP_URL richiede HTTPS (http consentito solo su localhost con DKP_MCP_ALLOW_LOCALHOST=true).')
    }
  } else if (parsed.protocol !== 'https:') {
    throw new Error(`Schema URL non consentito per DKP_MCP_URL: ${parsed.protocol}`)
  }

  const isDefaultHost = DEFAULT_ALLOWED_HOSTS.has(hostname)
  if (!isDefaultHost && !(allowLocalhost && isLocal) && !allowCustomHost) {
    throw new Error(
      `Host non autorizzato per DKP_MCP_URL (${hostname}). Usa un host DevKernelPulse o imposta DKP_MCP_ALLOW_CUSTOM_HOST=true.`
    )
  }

  return {
    url: parsed.toString(),
    redacted: `${parsed.origin}${parsed.pathname}`,
    isCustomHost: !isDefaultHost
  }
}

export function buildMcpRequestHeaders(apiKey, payload) {
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${apiKey}`
  }
  const metaVersion = payload?.params?._meta?.['io.modelcontextprotocol/protocolVersion']
  const method = typeof payload?.method === 'string' ? payload.method.trim() : ''
  if (metaVersion === '2026-07-28' || method === 'server/discover') {
    headers['MCP-Protocol-Version'] = '2026-07-28'
    if (method) headers['Mcp-Method'] = method
    if (method === 'tools/call' && typeof payload?.params?.name === 'string' && payload.params.name.trim()) {
      headers['Mcp-Name'] = payload.params.name.trim()
    }
  }
  return headers
}

export async function forwardJsonRpcLine(trimmedLine, deps) {
  const { endpoint, redactedEndpoint, apiKey, fetchImpl = fetch, timeoutMs = DEFAULT_TIMEOUT_MS, writeOut, writeErr } = deps

  let payload
  try {
    payload = JSON.parse(trimmedLine)
  } catch {
    writeOut(JSON.stringify({
      jsonrpc: '2.0',
      id: null,
      error: { code: -32700, message: 'Parse error' }
    }) + '\n')
    return
  }

  const hasId = payload && typeof payload === 'object' && Object.prototype.hasOwnProperty.call(payload, 'id') && payload.id !== undefined
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const res = await fetchImpl(endpoint, {
      method: 'POST',
      redirect: 'manual',
      signal: controller.signal,
      headers: buildMcpRequestHeaders(apiKey, payload),
      body: JSON.stringify(payload)
    })

    // Mai inoltrare Authorization su redirect 3xx
    if (res.status >= 300 && res.status < 400) {
      writeErr(`[dkp-mcp] Redirect HTTP ${res.status} rifiutato da ${redactedEndpoint}\n`)
      if (hasId) {
        writeOut(JSON.stringify({
          jsonrpc: '2.0',
          id: payload.id ?? null,
          error: { code: -32000, message: `DKP MCP redirect rifiutato (HTTP ${res.status})` }
        }) + '\n')
      }
      return
    }

    if (res.status === 202 || res.status === 204) {
      return
    }

    const text = (await res.text()).trim()
    if (!res.ok) {
      let detail = ''
      if (text) {
        try {
          const errJson = JSON.parse(text)
          detail = String(errJson?.error?.message || errJson?.statusMessage || errJson?.message || '').replace(/\s+/g, ' ').slice(0, 200)
        } catch {}
      }
      writeErr(`[dkp-mcp] HTTP ${res.status} da ${redactedEndpoint}${detail ? ': ' + detail : ''}\n`)
      if (hasId) {
        writeOut(JSON.stringify({
          jsonrpc: '2.0',
          id: payload.id ?? null,
          error: { code: -32000, message: `DKP MCP HTTP ${res.status}${detail ? ': ' + detail : ''}` }
        }) + '\n')
      }
      return
    }

    if (text) {
      try {
        writeOut(JSON.stringify(JSON.parse(text)) + '\n')
      } catch {
        writeOut(text.replace(/[\r\n]+/g, ' ') + '\n')
      }
    }
  } catch (err) {
    const isAbort = err?.name === 'AbortError'
    writeErr(`[dkp-mcp] Errore rete verso ${redactedEndpoint}: ${isAbort ? 'timeout' : (err?.message || 'errore sconosciuto')}\n`)
    if (hasId) {
      writeOut(JSON.stringify({
        jsonrpc: '2.0',
        id: payload?.id ?? null,
        error: { code: -32001, message: isAbort ? 'Timeout connessione al server MCP DKP' : 'Connessione al server MCP DKP non riuscita' }
      }) + '\n')
    }
  } finally {
    clearTimeout(timer)
  }
}

function isExecutedDirectly() {
  if (!process.argv[1]) return false
  return path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))
}

if (isExecutedDirectly()) {
  const apiKey = String(process.env.DKP_API_KEY || '').trim()
  if (!apiKey || !/^dkp_live_/i.test(apiKey)) {
    process.stderr.write('[dkp-mcp] ERRORE: imposta DKP_API_KEY (formato dkp_live_...) nell\'ambiente.\n')
    process.exit(1)
  }

  let validated
  try {
    validated = validateMcpEndpointUrl(process.env.DKP_MCP_URL || DEFAULT_ENDPOINT, {
      allowLocalhost: String(process.env.DKP_MCP_ALLOW_LOCALHOST || '').toLowerCase() === 'true',
      allowCustomHost: String(process.env.DKP_MCP_ALLOW_CUSTOM_HOST || '').toLowerCase() === 'true'
    })
  } catch (err) {
    process.stderr.write(`[dkp-mcp] ERRORE configurazione: ${err?.message || err}\n`)
    process.exit(1)
  }

  if (validated.isCustomHost) {
    process.stderr.write(`[dkp-mcp] ATTENZIONE: override endpoint attivo -> ${validated.redacted}\n`)
  }

  const parsedTimeout = Number(process.env.DKP_MCP_TIMEOUT_MS || DEFAULT_TIMEOUT_MS)
  const timeoutMs = Number.isFinite(parsedTimeout) && parsedTimeout >= 1000 && parsedTimeout <= 120_000
    ? parsedTimeout
    : DEFAULT_TIMEOUT_MS

  const rl = readline.createInterface({
    input: process.stdin,
    crlfDelay: Infinity
  })

  // Coda serializzata con backpressure per preservare ordine JSON-RPC su stdio
  let processing = Promise.resolve()
  const queue = []
  let draining = false

  const drain = async () => {
    if (draining) return
    draining = true
    rl.pause()
    try {
      while (queue.length > 0) {
        const line = queue.shift()
        await forwardJsonRpcLine(line, {
          endpoint: validated.url,
          redactedEndpoint: validated.redacted,
          apiKey,
          timeoutMs,
          writeOut: (chunk) => process.stdout.write(chunk),
          writeErr: (chunk) => process.stderr.write(chunk)
        })
      }
    } finally {
      draining = false
      rl.resume()
    }
  }

  rl.on('line', (line) => {
    const trimmed = line.trim()
    if (!trimmed) return
    queue.push(trimmed)
    processing = processing.then(drain).catch((err) => {
      process.stderr.write(`[dkp-mcp] Errore coda stdio: ${err?.message || err}\n`)
    })
  })

  rl.on('close', () => {
    processing.finally(() => {
      process.exitCode = 0
    })
  })

  process.stderr.write(`[dkp-mcp] Pronto (proxy stdio -> ${validated.redacted})\n`)
}
