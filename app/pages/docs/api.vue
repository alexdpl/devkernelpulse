<!-- app/pages/docs/api.vue -->
<script setup lang="ts">
import { ref, computed } from 'vue'
import DkpAdsWidget from '~/components/ads/DkpAdsWidget.vue'

const selectedLang = ref<'curl' | 'javascript' | 'python' | 'go'>('curl')
const searchQuery = ref('')
const selectedCategory = ref<'all' | 'public' | 'protected'>('all')
const copiedSnippet = ref(false)

interface Endpoint {
  id: string
  method: 'GET' | 'POST' | 'PUT' | 'DELETE'
  path: string
  title: string
  description: string
  protected: boolean
  rateLimit: string
  costPerReq: string
  extraHeaders?: Record<string, string>
  params?: { name: string; type: string; required: boolean; desc: string }[]
  bodyExample?: string
  responseExample: string
}

const endpoints: Endpoint[] = [
  {
    id: 'post-mcp',
    method: 'POST',
    path: '/api/mcp',
    title: 'Dual-Era MCP Server (JSON-RPC 2.0)',
    description:
      'Endpoint remoto Model Context Protocol (read-only su Vault e corpus pubblico). Richiede Authorization: Bearer dkp_live_... (risponde 401 senza token). Supporta la revisione 2026-07-28 (server/discover + header Streamable HTTP MCP-Protocol-Version, Mcp-Method, Mcp-Name) e legacy 2025-11-25 (handshake initialize). Tool esposti: sentinel_scan_code (SAST read-only; se useAi=true invia fino a 6.000 caratteri a OpenRouter) e sentinel_graphrag_audit (read-only su dkp_public; scrive telemetria in dkp_graph_runs). Proxy stdio locale: npx -y -p @devkernelpulse/cli dkp-mcp.',
    protected: true,
    rateLimit: 'Quota mensile atomica per piano (Free/Pro/Enterprise) + RPM fail-closed su /api/mcp',
    costPerReq: 'Metering atomico per chiamata protetta su Neon PostgreSQL',
    extraHeaders: {
      'MCP-Protocol-Version': '2026-07-28',
      'Mcp-Method': 'tools/call',
      'Mcp-Name': 'sentinel_scan_code'
    },
    params: [
      { name: 'jsonrpc', type: 'string', required: true, desc: 'Versione protocollo JSON-RPC ("2.0").' },
      { name: 'id', type: 'number | string', required: true, desc: 'Identificativo univoco della richiesta.' },
      { name: 'method', type: 'string', required: true, desc: 'server/discover (2026-07-28), initialize (2025-11-25), tools/list oppure tools/call.' },
      { name: 'params', type: 'object', required: false, desc: 'Parametri del metodo; per tools/call indica name (sentinel_scan_code | sentinel_graphrag_audit) e arguments.' }
    ],
    bodyExample: '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"sentinel_scan_code","arguments":{"code":"const q = \'SELECT * FROM t WHERE id=\' + id","language":"typescript","useAi":false}}}',
    responseExample: `// Esempio illustrativo envelope JSON-RPC 2.0 (POST /api/mcp)
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "protocolVersion": "2026-07-28",
    "tools": [
      "sentinel_scan_code",
      "sentinel_graphrag_audit"
    ]
  }
}`
  },
  {
    id: 'post-graphrag-query',
    method: 'POST',
    path: '/api/v1/graphrag/query',
    title: 'Sentinel GraphRAG (PulseGraph Engine) Query',
    description:
      'Interroga il grafo relazionale multi-tenant (Pure SQL search_tsv GIN + WITH RECURSIVE bidirezionale, pgvector pronto nello schema) con citazioni SHA-256, Evidence Path, verdetti Sentinelle e gate anti-allucinazione ABSTAIN. Protetto da API Gateway header-only (1x scrypt) e Cache-Control: no-store.',
    protected: true,
    rateLimit: '1.000 req/mese (Free, maxHops=1) | 50.000 req/mese (Pro, maxHops=2) | 1.000.000 req/mese (Enterprise, maxHops=2)',
    costPerReq: '1 Richiesta API dal contatore mensile (0 token AI su ABSTAIN)',
    params: [
      { name: 'query', type: 'string', required: true, desc: 'Domanda tecnica (min 3, max 500 caratteri). Segreti/token redatti prima dell elaborazione.' },
      { name: 'mode', type: 'string', required: false, desc: 'audit | fast | diff (default: audit)' },
      { name: 'maxHops', type: 'number', required: false, desc: 'Profondita attraversamento grafo: clamp lato server a 1 (FREE) o 2 (PRO/ENTERPRISE)' },
      { name: 'topK', type: 'number', required: false, desc: 'Numero massimo anchor iniziali (default: 5, max: 20)' },
      { name: 'notarize', type: 'boolean', required: false, desc: 'Se true e verdict != ABSTAIN, genera vaultProof SHA-256 (default: false)' }
    ],
    bodyExample: '{"query":"Come funziona la sicurezza auth RBAC con sessione HttpOnly?","mode":"audit","maxHops":1,"topK":5,"notarize":true}',
    responseExample: `{
  "success": true,
  "engine": "Sentinel GraphRAG / PulseGraph Engine v2.8.0",
  "runId": 42,
  "verdict": "PASS",
  "confidence": 0.86,
  "answer": "Trovati nodi verificati e relazioni nell Evidence Path...",
  "matchedTokens": ["sicurezza", "auth", "rbac", "sessione", "httponly"],
  "missingTokens": [],
  "citations": [
    {
      "nodeKey": "RULE-HTTPONLY-SESSION",
      "kind": "ARCH_RULE",
      "label": "Autenticazione solo cookie HttpOnly dkp_session",
      "refPath": "server/utils/session.ts",
      "sha256": "<64-hex-sha256>",
      "hop": 0,
      "score": 0.92
    }
  ],
  "evidencePath": [
    {
      "from": "FILE:server/utils/session.ts",
      "relation": "DEPENDS_ON",
      "to": "RULE-HTTPONLY-SESSION",
      "weight": 0.96,
      "sha256": "<64-hex-sha256>"
    }
  ],
  "sentinels": {
    "archGuard": { "status": "PASS", "note": "Nessuna violazione architetturale rilevata." },
    "securityWatch": { "status": "PASS", "note": "Mitigazioni verificate SHA-256." },
    "snippetMaster": { "status": "PASS", "note": "Integrita hash confermata." }
  },
  "hopsUsed": 1,
  "degradedFallback": false,
  "cached": false,
  "latencyMs": 124
}`
  },
  {
    id: 'post-sentinel-scan',
    method: 'POST',
    path: '/api/tools/sentinel-scan',
    title: 'Sentinel Scan SAST + AI & Scan Attestation',
    description:
      'Esegue analisi statica SAST (CWE, secret hardcoded, SQLi/XSS) con Sentinel AI opt-in (useAi: true, fino a 6.000 caratteri a OpenRouter) e Scan Attestation SHA-256 (attiva di default con chiave API, opt-in con notarize: true per Guest IP; notarize: false per saltarla). Chiave API opzionale (Guest IP: 5 req/ora).',
    protected: true,
    rateLimit: '5 req/ora (Guest IP) | 100 req/ora (Free) | 5.000 req/ora (Pro) | 100.000 req/ora (Enterprise)',
    costPerReq: '1 Richiesta API (usage_count +1)',
    bodyExample: `{
  "code": "const q = 'SELECT * FROM users WHERE id=' + req.query.id;",
  "language": "typescript",
  "filename": "users.repo.ts",
  "useAi": false
}`,
    responseExample: `{
  "success": true,
  "engine": "sentinel-deterministic-sast-v2.8.0",
  "audit": {
    "score": 42,
    "grade": "D",
    "passed": false,
    "findings": [{ "cwe": "CWE-89", "severity": "CRITICAL", "title": "SQL Injection" }]
  },
  "vaultProof": {
    "certificateType": "PROOF_OF_SAFETY_V1",
    "vaultHash": "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08"
  }
}`
  },
  {
    id: 'get-vault-ledger',
    method: 'GET',
    path: '/api/vault/ledger',
    title: 'Blockchain Vault Ledger (Verifica Pubblica)',
    description:
      'Restituisce il registro cronologico delle notarizzazioni SHA-256 (articoli, snippet e attestati Scan Attestation) archiviate su Pure SQL.',
    protected: false,
    rateLimit: '60 req/min per IP',
    costPerReq: 'Gratuito (Endpoint Pubblico)',
    params: [{ name: 'limit', type: 'number', required: false, desc: 'Numero massimo di record restituiti (default: 50)' }],
    responseExample: `{
  "success": true,
  "engine": "v2.8.0-PURE-SQL-NEXT",
  "entries": [
    {
      "vaultHash": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
      "entityType": "sentinel_scan",
      "title": "AuthGuard.ts [A+]",
      "notarizedAt": "2026-12-01T12:00:00Z"
    }
  ]
}`
  },
  {
    id: 'post-ai-chat',
    method: 'POST',
    path: '/api/ai/chat',
    title: 'Neural AI Chat & OpenUI Streaming',
    description:
      'Endpoint di routing dinamico verso OpenRouter (DKP Trinity). Gestisce la generazione in streaming di codice UI e componenti Tailwind. Il Bearer token viene validato in volo (SHA-256) su Neon Pure SQL ed ogni chiamata consuma 1 credito dalla quota.',
    protected: true,
    rateLimit: 'Free: 1.000 req/mo | Pro: 50.000 req/mo | Enterprise: 1.000.000 req/mo',
    costPerReq: '1 Richiesta API (usage_count +1)',
    params: [],
    bodyExample: `{
  "model": "dkp-coder",
  "messages": [
    { "role": "user", "content": "Crea un badge di stato pulsante verde in Tailwind CSS" }
  ],
  "systemPrompt": "Sei un assistente esperto di programmazione OpenUI.",
  "temperature": 0.7,
  "maxTokens": 2048
}`,
    responseExample: `// Risposta HTTP 200 (Streaming text/plain compatibile con Vercel AI SDK)
0:"Ecco il badge richiesto:"
0:"\\n\`\`\`html"
0:"\\n<div class=\\"inline-flex items-center gap-2 px-3 py-1 bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 rounded-full text-xs font-bold\\">"
0:"\\n  <span class=\\"w-2 h-2 rounded-full bg-emerald-400 animate-pulse\\"></span> Online"
0:"\\n</div>"`
  },
  {
    id: 'post-nodes-publish',
    method: 'POST',
    path: '/api/nodes',
    title: 'DKP Talks Hub - Pubblicazione & Pulse Sentinel',
    description:
      'Pubblica un nuovo Node (snippet o post dev) nella community. Il contenuto viene scansionato in tempo reale da Pulse Sentinel per bloccare spam, SQL/XSS injection o malware prima dell’inserimento su Neon PostgreSQL Pure SQL.',
    protected: true,
    rateLimit: '100 req/ora (Free) | 500 req/ora (Pro)',
    costPerReq: '1 Richiesta API + Reward +50 XP al superamento della moderazione',
    params: [],
    bodyExample: `{
  "title": "Nuxt 4 Nitro Server Handler Pattern v2.8",
  "content": "Ecco come strutturare un middleware Pure SQL per la gestione dinamica delle API Keys...",
  "tags": ["nuxt", "typescript", "pure-sql"]
}`,
    responseExample: `{
  "success": true,
  "node_id": "nd_992140",
  "engine": "v2.8.0-PURE-SQL-NEXT",
  "moderation": {
    "status": "APPROVED",
    "sentinel_model": "google/gemini-2.0-flash-exp:free",
    "safety_score": 0.99
  },
  "reward": {
    "xp_gained": 50,
    "current_user_xp": 1450
  }
}`
  },
  {
    id: 'post-proof-of-code',
    method: 'POST',
    path: '/api/v2/vault/notarize',
    title: 'Notarizzazione Proof of Code Vault',
    description:
      'Calcola l’hash crittografico SHA-256 e genera un attestato SHA-256 verificabile per un frammento di codice, documento tecnico o articolo salvandolo tramite query parametrizzate Pure SQL su Neon DB.',
    protected: true,
    rateLimit: '10 req/min (Free) | 200 req/min (Pro)',
    costPerReq: '1 Richiesta API + Reward +100 XP automatici nel Vault',
    bodyExample: `{
  "title": "SmartContract_Auth_v26.sol",
  "source_code": "function verifyHash(code) { return sha256(code); }",
  "language": "solidity"
}`,
    responseExample: `{
  "status": "notarized",
  "engine": "v2.8.0-PURE-SQL-NEXT",
  "vault_id": "vlt_88120491",
  "sha256": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
  "timestamp": "2026-11-28T07:50:00Z",
  "verification_url": "https://devkernelpulse.org/nodes/n/blockchain-vault"
}`
  },
  {
    id: 'get-commercial-data',
    method: 'GET',
    path: '/api/v1/data',
    title: 'Commercial Suite Data Stream (Pure SQL)',
    description:
      'Endpoint ad alte prestazioni protetto da API Gateway per l’estrazione dei dati. Applica il metering Nitro a latenza sub-10ms tramite query Pure SQL su key_hash.',
    protected: true,
    rateLimit: '1.000 req/mese (Free) | 50.000 req/mese (Pro) | 1.000.000 req/mese (Enterprise)',
    costPerReq: '1 Richiesta API dal contatore mensile',
    params: [{ name: 'format', type: 'string', required: false, desc: 'Formato di output dei dati (json | xml, default: json)' }],
    responseExample: `{
  "success": true,
  "message": "Accesso autorizzato alle API commerciali DevKernelPulse v2.8.0-PURE-SQL-NEXT",
  "clientContext": {
    "keyId": 42,
    "keyName": "App Produzione Mobile",
    "roleTier": "PRO",
    "requestsUsed": 129,
    "requestsMax": 50000
  },
  "data": {
    "status": "OPERATIONAL",
    "service": "DKP Commercial Suite v2.8",
    "timestamp": "2026-11-28T07:50:00.000Z"
  }
}`
  },
  {
    id: 'get-blog-posts',
    method: 'GET',
    path: '/api/blog/posts',
    title: 'DKP Editorial Hub Articoli & Vault Feed',
    description:
      'Estrae la lista completa degli articoli tecnici pubblicati nella community e notarizzati nel Vault DKP, ordinati cronologicamente dal più recente.',
    protected: false,
    rateLimit: '60 req/min per IP',
    costPerReq: 'Gratuito (Endpoint Pubblico)',
    params: [],
    responseExample: `{
  "success": true,
  "engine": "v2.8.0-PURE-SQL-NEXT",
  "data": [
    {
      "id": 88,
      "slug": "migrazione-dkp-v26-pure-sql",
      "title": "Architettura DevKernelPulse v2.8.0-PURE-SQL-NEXT",
      "categoryName": "System Architecture",
      "isVerified": true,
      "views": 340,
      "likes": 45
    }
  ]
}`
  }
]

const activeEndpointId = ref<string>(endpoints[0].id)

const activeEndpoint = computed(() => endpoints.find((e) => e.id === activeEndpointId.value) || endpoints[0])

const filteredEndpoints = computed(() => {
  return endpoints.filter((e) => {
    const q = searchQuery.value.toLowerCase()
    const matchesSearch = e.title.toLowerCase().includes(q) || e.path.toLowerCase().includes(q)
    if (selectedCategory.value === 'protected') return matchesSearch && e.protected
    if (selectedCategory.value === 'public') return matchesSearch && !e.protected
    return matchesSearch
  })
})

function getSnippet(endpoint: Endpoint, lang: string) {
  const baseUrl = 'https://devkernelpulse.org'
  const extraLines = endpoint.extraHeaders ? Object.entries(endpoint.extraHeaders) : []

  if (lang === 'curl') {
    const extraCurl = extraLines.map(([k, v]) => `\\\n  -H "${k}: ${v}"`).join(' ')
    return `curl -X ${endpoint.method} "${baseUrl}${endpoint.path}" \\
  -H "Content-Type: application/json" ${endpoint.protected ? '\\\n  -H "Authorization: Bearer dkp_live_test_tua_api_key"' : ''} ${extraCurl} ${endpoint.bodyExample ? `\\\n  -d '${endpoint.bodyExample.replace(/\n/g, '')}'` : ''}`
  }

  if (lang === 'javascript') {
    const extraJs = extraLines.map(([k, v]) => `,\n    '${k}': '${v}'`).join('')
    return `const response = await fetch('${baseUrl}${endpoint.path}', {
  method: '${endpoint.method}',
  headers: {
    'Content-Type': 'application/json'${endpoint.protected ? ",\n    'Authorization': 'Bearer dkp_live_test_tua_api_key'" : ''}${extraJs}
  }${endpoint.bodyExample ? `,\n  body: JSON.stringify(${endpoint.bodyExample})` : ''}
});
const data = await response.json();
console.log(data);`
  }

  if (lang === 'python') {
    const extraPy = extraLines.map(([k, v]) => `,\n    "${k}": "${v}"`).join('')
    return `import requests

url = "${baseUrl}${endpoint.path}"
headers = {
    "Content-Type": "application/json"${endpoint.protected ? ',\n    "Authorization": "Bearer dkp_live_test_tua_api_key"' : ''}${extraPy}
}
${endpoint.bodyExample ? `payload = ${endpoint.bodyExample}\nresponse = requests.${endpoint.method.toLowerCase()}(url, json=payload, headers=headers)` : `response = requests.${endpoint.method.toLowerCase()}(url, headers=headers)`}

print(response.json())`
  }

  if (lang === 'go') {
    const extraGo = extraLines.map(([k, v]) => `\n    req.Header.Add("${k}", "${v}")`).join('')
    return `package main

import (
    "fmt"
    "net/http"
    "io"
)

func main() {
    url := "${baseUrl}${endpoint.path}"
    req, _ := http.NewRequest("${endpoint.method}", url, nil)
    req.Header.Add("Content-Type", "application/json")
    ${endpoint.protected ? 'req.Header.Add("Authorization", "Bearer dkp_live_test_tua_api_key")' : ''}${extraGo}

    res, _ := http.DefaultClient.Do(req)
    defer res.Body.Close()
    body, _ := io.ReadAll(res.Body)
    fmt.Println(string(body))
}`
  }

  return ''
}

function copyCodeSnippet() {
  if (typeof navigator !== 'undefined' && navigator.clipboard && activeEndpoint.value) {
    navigator.clipboard.writeText(getSnippet(activeEndpoint.value, selectedLang.value))
    copiedSnippet.value = true
    setTimeout(() => {
      copiedSnippet.value = false
    }, 2000)
  }
}

useDkpSeo({
  title: 'API & MCP Docs - DevKernelPulse v2.8.2',
  description: 'Documentazione API e server MCP (/api/mcp) di DevKernelPulse: autenticazione Bearer dkp_live_, header Streamable HTTP, endpoint tool, notarizzazione Vault e SDK/CLI v2.8.2 (MIT).',
  type: 'website',
  canonicalPath: '/docs/api'
})
</script>

<template>
  <DkpLayout
    title="Docs - API & Gateway"
    subtitle="Riferimento endpoint REST, MCP Server e payload JSON"
    :show-sidebar-ads="true"
  >
    <div class="min-h-screen bg-[#020617] text-slate-200 px-4 sm:px-6 py-8 pb-20 font-sans">
      <div class="max-w-7xl mx-auto flex flex-col gap-6">
        <!-- 1. BARRA ORIZZONTALE 4 PILASTRI ECOSISTEMA DKP -->
        <nav aria-label="Navigazione Ecosistema DKP" class="flex flex-wrap gap-2.5 justify-between items-center font-mono bg-[#080e1e] border border-slate-800 p-3.5 rounded-2xl shadow-lg">
          <NuxtLink to="/tools/nexus-api-explorer" class="px-4 py-2 bg-cyan-500/15 border border-cyan-400/50 hover:bg-cyan-500/25 text-cyan-300 font-extrabold text-xs rounded-xl transition-all no-underline">⚡ Apri Nexus API Explorer (Live)</NuxtLink>
          <div class="flex flex-wrap gap-2">
            <NuxtLink
              to="/vault"
              class="px-3.5 py-2 bg-[#020617] border border-slate-800 hover:border-amber-400 text-amber-300 font-extrabold text-xs rounded-xl no-underline transition-all"
            >
              DKP Vault Ledger
            </NuxtLink>

            <NuxtLink
              to="/nodes"
              class="px-3.5 py-2 bg-[#020617] border border-slate-800 hover:border-violet-400 text-violet-300 font-extrabold text-xs rounded-xl no-underline transition-all"
            >
              DKP Talks Hub
            </NuxtLink>

            <NuxtLink
              to="/tools"
              class="px-3.5 py-2 bg-[#020617] border border-slate-800 hover:border-cyan-400 text-cyan-300 font-extrabold text-xs rounded-xl no-underline transition-all"
            >
              Developer Tools
            </NuxtLink>

            <NuxtLink
              to="/blog"
              class="px-3.5 py-2 bg-[#020617] border border-slate-800 hover:border-amber-400 text-amber-300 font-extrabold text-xs rounded-xl no-underline transition-all"
            >
              DKP Editorial Hub
            </NuxtLink>
          </div>

          <NuxtLink
            to="/docs/ecosystem"
            class="px-3.5 py-2 bg-violet-500/15 border border-violet-500/35 hover:border-violet-400 text-violet-200 font-extrabold text-xs rounded-xl no-underline transition-all"
          >
            Docs Ecosistema &amp; BEMYAGENT &rarr;
          </NuxtLink>
        </nav>

        <!-- 2. BARRA ORIZZONTALE SELEZIONE ENDPOINT (FULL-WIDTH TABS) -->
        <section aria-label="Selettore Endpoint API" class="bg-[#080e1e] border border-cyan-500/30 rounded-2xl p-5 flex flex-col gap-4 shadow-xl">
          <div class="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-800/80">
            <div class="flex items-center gap-2.5 flex-wrap">
              <h2 class="text-white font-extrabold text-base sm:text-lg m-0">DKP API Console</h2>
              <span class="text-[10px] font-mono bg-emerald-500/15 text-emerald-400 border border-emerald-500/35 px-2.5 py-0.5 rounded-md font-black">
                v2.8.0-PURE-SQL-NEXT &bull; SDK/CLI v2.8.2 (MIT)
              </span>
            </div>

            <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <input
                v-model="searchQuery"
                type="text"
                placeholder="Cerca endpoint o URL..."
                class="bg-[#020617] border border-slate-800 focus:border-cyan-400 text-white px-3.5 py-2 rounded-xl text-xs font-mono outline-none transition-colors min-w-[230px]"
              />

              <div class="flex gap-1 bg-[#020617] p-1 rounded-xl border border-slate-800 font-mono">
                <button
                  type="button"
                  @click="selectedCategory = 'all'"
                  :class="['px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer', selectedCategory === 'all' ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40' : 'text-slate-400 hover:text-slate-200']"
                >
                  Tutti ({{ endpoints.length }})
                </button>
                <button
                  type="button"
                  @click="selectedCategory = 'public'"
                  :class="['px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer', selectedCategory === 'public' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' : 'text-slate-400 hover:text-slate-200']"
                >
                  Pubblici
                </button>
                <button
                  type="button"
                  @click="selectedCategory = 'protected'"
                  :class="['px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer', selectedCategory === 'protected' ? 'bg-violet-500/20 text-violet-300 border border-violet-500/40' : 'text-slate-400 hover:text-slate-200']"
                >
                  Protetti
                </button>
              </div>
            </div>
          </div>

          <!-- GRIGLIA ORIZZONTALE TAB ENDPOINT -->
          <div v-if="filteredEndpoints.length > 0" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 auto-rows-fr">
            <button
              v-for="e in filteredEndpoints"
              :key="e.id"
              type="button"
              @click="activeEndpointId = e.id"
              :class="[
                'h-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl border text-left transition-all cursor-pointer',
                activeEndpointId === e.id
                  ? 'bg-[#020617] border-cyan-400/70 shadow-[0_0_16px_rgba(34,211,238,0.16)]'
                  : 'bg-[#020617]/60 border-slate-800 hover:border-slate-700'
              ]"
            >
              <div class="flex items-center gap-2.5 min-w-0">
                <span
                  :class="[
                    'text-[10px] font-mono font-black px-2 py-0.5 rounded uppercase shrink-0 border',
                    e.method === 'GET'
                      ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35'
                      : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                  ]"
                >
                  {{ e.method }}
                </span>
                <div class="flex flex-col min-w-0">
                  <span :class="['text-xs font-bold truncate', activeEndpointId === e.id ? 'text-cyan-200' : 'text-slate-200']">
                    {{ e.title }}
                  </span>
                  <code class="text-[10px] font-mono text-slate-400 truncate">{{ e.path }}</code>
                </div>
              </div>

              <span
                class="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded shrink-0"
                :class="e.protected ? 'bg-amber-500/15 text-amber-300' : 'bg-emerald-500/15 text-emerald-300'"
              >
                {{ e.protected ? 'KEY' : 'OPEN' }}
              </span>
            </button>
          </div>

          <p v-else class="text-xs text-slate-400 font-mono text-center py-3 m-0">
            Nessun endpoint trovato per "{{ searchQuery }}".
          </p>
        </section>

        <!-- 2B. RIEPILOGO RAPIDO MCP SERVER -->
        <section id="mcp" class="bg-[#080e1e] border border-violet-500/40 rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xl">
          <div class="flex flex-col gap-1.5">
            <div class="flex items-center gap-2.5 flex-wrap">
              <h3 class="text-violet-200 font-extrabold text-base m-0">Remote MCP Server (POST /api/mcp)</h3>
              <span class="text-[10px] font-mono bg-violet-500/15 text-violet-300 border border-violet-500/35 px-2.5 py-0.5 rounded font-bold">
                2026-07-28 &bull; 2025-11-25
              </span>
            </div>
            <p class="text-xs sm:text-sm text-slate-300 leading-relaxed m-0">
              Auth: <code class="text-emerald-400 font-mono text-xs">Authorization: Bearer dkp_live_...</code> (401 senza token).
              Header Streamable HTTP: <code class="text-cyan-300 font-mono text-xs">MCP-Protocol-Version</code>, <code class="text-cyan-300 font-mono text-xs">Mcp-Method</code>, <code class="text-cyan-300 font-mono text-xs">Mcp-Name</code>.
              Tool: <code class="text-violet-300 font-mono text-xs">sentinel_scan_code</code> e <code class="text-violet-300 font-mono text-xs">sentinel_graphrag_audit</code>.
            </p>
          </div>
          <div class="flex flex-wrap gap-2 shrink-0 font-mono text-xs">
            <button
              type="button"
              @click="activeEndpointId = 'post-mcp'"
              class="px-4 py-2 bg-violet-500/15 border border-violet-400/50 hover:bg-violet-500/25 text-violet-200 font-bold rounded-xl cursor-pointer transition-colors"
            >
              Ispeziona /api/mcp
            </button>
            <NuxtLink
              to="/docs/cli-automation#mcp"
              class="px-4 py-2 bg-[#020617] border border-slate-700 hover:border-cyan-400 text-cyan-300 font-bold rounded-xl no-underline transition-colors"
            >
              Config dkp-mcp &rarr;
            </NuxtLink>
          </div>
        </section>

        <!-- 3. CONSUMO API & METERING PURE SQL (FULL-WIDTH ORIZZONTALE) -->
        <section class="bg-[#080e1e] border border-slate-800 rounded-2xl p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center shadow-xl">
          <div class="lg:col-span-8 flex flex-col gap-2">
            <div class="flex items-center gap-2.5 flex-wrap">
              <h3 class="text-white font-extrabold text-base m-0">Consumo API &amp; Metering Pure SQL</h3>
              <span class="text-[10px] font-mono bg-cyan-500/15 text-cyan-300 border border-cyan-500/35 px-2.5 py-0.5 rounded font-bold">
                SHA-256 ZERO-TRUST
              </span>
            </div>
            <p class="text-sm text-slate-300 leading-relaxed m-0">
              Tutte le chiamate protette verso il Gateway DKP (Neural Playground, Talks Hub, Vault, MCP Server e Commercial Suite)
              <strong class="text-emerald-400">consumano 1 credito</strong> scalando direttamente dal contatore
              <code class="text-cyan-300 bg-[#020617] px-1.5 py-0.5 rounded text-xs">usage_count</code> su Neon PostgreSQL.
              Invia l'header <code class="text-cyan-300 bg-[#020617] px-1.5 py-0.5 rounded text-xs">Authorization: Bearer dkp_live_...</code>.
            </p>
          </div>

          <div class="lg:col-span-4 text-xs text-slate-300 bg-[#020617] border border-amber-500/30 p-4 rounded-xl font-mono">
            <strong class="text-amber-300 block mb-2">Quote Mensili &amp; Rate Limit Orari:</strong>
            <ul class="flex flex-col gap-1.5 m-0 p-0 list-none">
              <li><span class="text-slate-400 font-extrabold">GUEST:</span> demo senza chiave &bull; 5 req/ora</li>
              <li><span class="text-slate-200 font-extrabold">FREE:</span> 1.000 req/mese &bull; 100 req/ora</li>
              <li><span class="text-emerald-400 font-extrabold">PRO:</span> 50.000 req/mese &bull; 5.000 req/ora</li>
              <li><span class="text-amber-400 font-extrabold">ENTERPRISE:</span> 1.000.000 req/mese &bull; 100.000 req/ora</li>
              <li><span class="text-cyan-300 font-extrabold">ADMIN:</span> 1.000.000 req/ora</li>
            </ul>
            <div class="mt-3 pt-2.5 border-t border-slate-800 text-[10px] leading-relaxed text-slate-400">
              Base URL canonico: <span class="text-slate-200">https://devkernelpulse.org</span> (alias attivo: <span class="text-slate-200">api.devkernelpulse.org</span>). Chiave: <span class="text-slate-200">dkp_live_...</span>.
            </div>
          </div>
        </section>

        <!-- 4. SCHEDA DETTAGLIO ENDPOINT & SNIPPET GENERATOR (100% FULL WIDTH) -->
        <main v-if="activeEndpoint" class="bg-[#080e1e] border border-slate-800 rounded-2xl p-6 sm:p-8 min-w-0 overflow-hidden shadow-xl">
          <div class="flex justify-between items-center mb-4 flex-wrap gap-3 pb-4 border-b border-slate-800/80">
            <div class="flex items-center gap-3 flex-wrap">
              <span
                :class="[
                  'text-xs font-mono font-black px-3 py-1 rounded-lg uppercase border',
                  activeEndpoint.method === 'GET'
                    ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35'
                    : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                ]"
              >
                {{ activeEndpoint.method }}
              </span>
              <code class="text-white text-base sm:text-xl font-bold font-mono break-all">{{ activeEndpoint.path }}</code>
            </div>

            <span
              v-if="activeEndpoint.protected"
              class="bg-amber-500/15 text-amber-300 border border-amber-500/35 text-xs font-mono font-bold px-3 py-1 rounded-lg"
            >
              API Key Required
            </span>
            <span
              v-else
              class="bg-emerald-500/15 text-emerald-300 border border-emerald-500/35 text-xs font-mono font-bold px-3 py-1 rounded-lg"
            >
              Public Endpoint
            </span>
          </div>

          <h3 class="text-white font-black text-xl sm:text-2xl mb-2">{{ activeEndpoint.title }}</h3>
          <p class="text-slate-300 text-sm sm:text-base mb-6 leading-relaxed">{{ activeEndpoint.description }}</p>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6 auto-rows-fr">
            <div class="bg-[#020617] border border-slate-800 p-4 rounded-xl flex flex-col justify-center gap-1">
              <span class="text-[11px] font-mono text-cyan-400 font-bold uppercase">Allocazione &amp; Rate Limit:</span>
              <span class="text-xs sm:text-sm text-slate-200 font-semibold">{{ activeEndpoint.rateLimit }}</span>
            </div>
            <div class="bg-[#020617] border border-emerald-500/30 p-4 rounded-xl flex flex-col justify-center gap-1">
              <span class="text-[11px] font-mono text-emerald-400 font-bold uppercase">Costo &amp; Metering:</span>
              <span class="text-xs sm:text-sm text-emerald-300 font-extrabold">{{ activeEndpoint.costPerReq }}</span>
            </div>
          </div>

          <!-- PARAMETRI -->
          <div v-if="activeEndpoint.params && activeEndpoint.params.length" class="mb-6">
            <h4 class="text-white font-bold text-sm mb-3">{{ activeEndpoint.method === 'GET' ? 'Query Parameters' : 'Body Parameters' }}</h4>
            <div class="w-full overflow-x-auto border border-slate-800 rounded-xl">
              <table class="w-full border-collapse min-w-[500px] text-left text-xs sm:text-sm">
                <thead>
                  <tr class="bg-[#020617] text-slate-300 border-b border-slate-800">
                    <th class="p-3 font-mono">Parametro</th>
                    <th class="p-3 font-mono">Tipo</th>
                    <th class="p-3 font-mono">Obbligatorio</th>
                    <th class="p-3">Descrizione</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="p in activeEndpoint.params" :key="p.name" class="border-b border-slate-800/70 last:border-none">
                    <td class="p-3"><code class="text-cyan-300 font-mono font-bold">{{ p.name }}</code></td>
                    <td class="p-3"><span class="text-emerald-400 font-mono">{{ p.type }}</span></td>
                    <td class="p-3 text-slate-400">{{ p.required ? 'Sì' : 'No' }}</td>
                    <td class="p-3 text-slate-300">{{ p.desc }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <!-- CODE SNIPPET GENERATOR -->
          <div class="mt-6 bg-[#020617] border border-slate-800 rounded-xl overflow-hidden">
            <div class="bg-[#0c1428] px-4 py-2.5 flex justify-between items-center border-b border-slate-800 flex-wrap gap-2">
              <h4 class="m-0 text-white text-xs font-mono font-bold">Code Snippet Generato</h4>
              <div class="flex items-center gap-1.5 font-mono">
                <button
                  v-for="lang in (['curl', 'javascript', 'python', 'go'] as const)"
                  :key="lang"
                  type="button"
                  @click="selectedLang = lang"
                  :class="[
                    'text-xs font-bold px-2.5 py-1 rounded-lg cursor-pointer transition-colors',
                    selectedLang === lang
                      ? 'text-cyan-300 bg-cyan-500/15 border border-cyan-500/35'
                      : 'text-slate-400 hover:text-slate-200'
                  ]"
                >
                  {{ lang === 'curl' ? 'cURL' : lang === 'javascript' ? 'JS / TS' : lang === 'python' ? 'Python' : 'Go' }}
                </button>
                <button
                  type="button"
                  @click="copyCodeSnippet"
                  class="ml-2 text-xs font-bold px-3 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/35 hover:bg-emerald-500/25 text-emerald-300 cursor-pointer transition-colors"
                >
                  {{ copiedSnippet ? 'Copiato!' : 'Copia' }}
                </button>
              </div>
            </div>

            <div class="max-w-full overflow-x-auto bg-[#020617]">
              <pre class="m-0 p-5 text-cyan-300 font-mono text-xs leading-relaxed whitespace-pre"><code>{{ getSnippet(activeEndpoint, selectedLang) }}</code></pre>
            </div>
          </div>

          <!-- ESEMPIO RISPOSTA JSON / STREAM -->
          <div class="mt-6">
            <h4 class="text-white text-xs font-mono font-bold uppercase tracking-wider mb-2.5">
              Esempio Risposta HTTP / Stream Payload
            </h4>
            <div class="max-w-full overflow-x-auto bg-[#020617] border border-slate-800 rounded-xl">
              <pre class="m-0 p-5 text-emerald-400 font-mono text-xs leading-relaxed whitespace-pre"><code>{{ activeEndpoint.responseExample }}</code></pre>
            </div>
          </div>
        </main>

        <!-- FOOTER NAVIGATION -->
        <div class="flex flex-wrap justify-between items-center gap-4 pt-6 border-t border-slate-800 font-mono text-xs">
          <NuxtLink to="/tools" class="text-cyan-400 hover:text-emerald-400 font-bold transition-colors no-underline">
            &larr; Ritorna ai Developer Tools
          </NuxtLink>
          <NuxtLink to="/docs/cli-automation" class="text-emerald-400 hover:underline font-bold no-underline">
            Vai a DKP CLI, Automation &amp; MCP v2.8.2 &rarr;
          </NuxtLink>
        </div>
      </div>
    </div>

    <DkpAdsWidget
      placement="feedInline"
      layout="horizontal"
      :limit="3"
      :show-advertise-link="true"
    />
  </DkpLayout>
</template>