#!/usr/bin/env node
// cli/dkp-mcp.mjs — Proxy stdio sottile verso POST /api/mcp (zero credenziali DB)
import readline from 'node:readline'

const ENDPOINT = (process.env.DKP_MCP_URL || 'https://devkernelpulse.org/api/mcp').trim()
const API_KEY = (process.env.DKP_API_KEY || '').trim()

if (!API_KEY || !/^dkp_live_/i.test(API_KEY)) {
  process.stderr.write('[dkp-mcp] ERRORE: imposta DKP_API_KEY (formato dkp_live_...) nell\'ambiente.\n')
  process.exit(1)
}

const rl = readline.createInterface({
  input: process.stdin,
  crlfDelay: Infinity
})

rl.on('line', async (line) => {
  const trimmed = line.trim()
  if (!trimmed) return

  let payload
  try {
    payload = JSON.parse(trimmed)
  } catch {
    process.stdout.write(JSON.stringify({
      jsonrpc: '2.0',
      id: null,
      error: { code: -32700, message: 'Parse error' }
    }) + '\n')
    return
  }

  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${API_KEY}`
      },
      body: JSON.stringify(payload)
    })

    const text = await res.text()
    if (!res.ok) {
      process.stderr.write(`[dkp-mcp] HTTP ${res.status} da ${ENDPOINT}\n`)
      process.stdout.write(JSON.stringify({
        jsonrpc: '2.0',
        id: payload?.id ?? null,
        error: { code: -32000, message: `DKP MCP HTTP ${res.status}` }
      }) + '\n')
      return
    }

    process.stdout.write(text.trim() + '\n')
  } catch (err) {
    process.stderr.write(`[dkp-mcp] Errore rete: ${err?.message || err}\n`)
    process.stdout.write(JSON.stringify({
      jsonrpc: '2.0',
      id: payload?.id ?? null,
      error: { code: -32001, message: 'Connessione al server MCP DKP non riuscita' }
    }) + '\n')
  }
})

process.stderr.write(`[dkp-mcp] Pronto (proxy stdio -> ${ENDPOINT})\n`)