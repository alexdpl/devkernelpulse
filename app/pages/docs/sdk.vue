<!-- app/pages/docs/sdk.vue -->
<script setup lang="ts">
import { ref } from 'vue'
import DkpAdsWidget from '~/components/ads/DkpAdsWidget.vue'

const activeLang = ref<'node' | 'cli' | 'curl' | 'python' | 'go'>('node')
const activeCliCmd = ref<'status' | 'scan' | 'notarize' | 'mcp' | 'env'>('status')
const copiedKey = ref<string | null>(null)

const npmInstall = 'npm install @devkernelpulse/sdk@latest'

const sdkMainExample = `import { createDkpClient, DKPClient } from '@devkernelpulse/sdk'

// SDK Client v2.8.2 (MIT): tutte le chiamate restituiscono { ok, status, data }
const dkpV28 = createDkpClient({ apiKey: process.env.DKP_LIVE_API_KEY })

// 1. Inizializzazione del client unificato
const dkp = new DKPClient({
  apiKey: process.env.DKP_API_KEY, // Chiave SaaS dkp_live_...
  environment: 'production'
})

// 2. Audit SAST Sentinel + Notarizzazione Vault Pure SQL
async function secureDeploy() {
  const scan = await dkp.sentinel.scan({ code: 'const key = "secret"', language: 'typescript', filename: 'auth.ts', useAi: false })

  if (!scan.ok || !scan.data?.audit?.passed || scan.data.audit.score < 75) {
    throw new Error('Deploy bloccato da Pulse Sentinel AI v2.8!')
  }

  const cert = await dkp.vault.notarize({
    title: 'Deploy Pure SQL v2.8',
    content: 'Codice verificato e firmato...',
    language: 'typescript'
  })

  if (!cert.ok) throw new Error('Notarizzazione Vault fallita: HTTP ' + cert.status)
  console.log('Certificato Vault SHA-256:', cert.data)
}

// 3. Pubblicazione automatica nel DKP Editorial Hub (+150 XP)
async function publishReleaseNotes() {
  const article = await dkp.blog.publish({
    title: 'Migration Report: Pure SQL Performance',
    content: '## Benchmark\\nLatenza media scesa sotto gli 8ms...',
    category: 'System Architecture',
    notarize: true
  })

  if (!article.ok) throw new Error('Pubblicazione fallita: HTTP ' + article.status)
  console.log('Articolo live:', article.data?.url ?? article.data)
}

// 4. Chat AI con DKP Coder (Trinity Engine) - risposta wrapper JSON
async function generateUI() {
  const res = await dkp.ai.chat({
    model: 'dkp-coder',
    messages: [{ role: 'user', content: 'Crea un pulsante verde in Tailwind' }]
  })

  if (!res.ok) throw new Error('Errore AI: HTTP ' + res.status)
  console.log(res.data)
}`

const curlExample = `# Verifica pubblica edge (nessuna chiave richiesta)
curl -sS https://devkernelpulse.org/api/nodes/tree | head -c 300

# Discovery MCP protocollo 2026-07-28 (richiede Bearer dkp_live_...)
curl -sS -X POST https://devkernelpulse.org/api/mcp \\
  -H "Authorization: Bearer $DKP_API_KEY" \\
  -H "Content-Type: application/json" \\
  -H "MCP-Protocol-Version: 2026-07-28" \\
  -H "Mcp-Method: server/discover" \\
  -d '{"jsonrpc":"2.0","id":1,"method":"server/discover","params":{}}'`

const pythonExample = `# Nessun pacchetto PyPI pubblicato: usa HTTP/REST o /api/mcp con Bearer token
import json, os, urllib.request

api_key = os.environ["DKP_API_KEY"]
req = urllib.request.Request(
    "https://devkernelpulse.org/api/tools/verify-key",
    data=json.dumps({"apiKey": api_key}).encode(),
    headers={
        "Content-Type": "application/json",
        "Authorization": f"Bearer {api_key}"
    },
    method="POST",
)
with urllib.request.urlopen(req) as resp:
    print(resp.status, resp.read().decode())`

const goExample = `// Nessun modulo Go pubblicato: usa net/http verso gli endpoint REST o /api/mcp
req, _ := http.NewRequest("GET", "https://devkernelpulse.org/api/nodes/tree", nil)
req.Header.Set("Accept", "application/json")
resp, err := http.DefaultClient.Do(req)
if err != nil {
    panic(err)
}
defer resp.Body.Close()`

const mcpJsonExample = `{
  "mcpServers": {
    "devkernelpulse": {
      "command": "npx",
      "args": ["-y", "-p", "@devkernelpulse/cli", "dkp-mcp"],
      "env": {
        "DKP_API_KEY": "dkp_live_YOUR_KEY_HERE",
        "DKP_MCP_URL": "https://devkernelpulse.org/api/mcp"
      }
    }
  }
}`

function copySnippet(key: string, text: string) {
  if (typeof navigator !== 'undefined' && navigator.clipboard) {
    navigator.clipboard.writeText(text)
    copiedKey.value = key
    setTimeout(() => { copiedKey.value = null }, 2000)
  }
}

useDkpSeo({
  title: 'SDK & CLI Docs v2.8.2 - DevKernelPulse',
  description: 'Documentazione ufficiale per @devkernelpulse/sdk v2.8.2 (MIT), @devkernelpulse/cli v2.8.2 (MIT) e integrazione REST/MCP.',
  type: 'website',
  canonicalPath: '/docs/sdk'
})
</script>

<template>
  <DkpLayout
    title="Docs - SDK & Client"
    subtitle="Integrazione applicativa TypeScript, CLI e MCP"
    :show-sidebar-ads="true"
  >
    <div class="min-h-screen bg-[#020420] text-slate-200 px-4 sm:px-6 py-10 pb-20 font-sans">
      <div class="max-w-6xl mx-auto flex flex-col gap-10">

        <!-- BARRA 4 PILASTRI ECOSISTEMA DKP v2.8 -->
        <nav aria-label="Navigazione Ecosistema DKP" class="flex flex-wrap gap-2.5 justify-center font-mono bg-[#090d16] border border-slate-800 p-3 rounded-2xl shadow-lg">
          <NuxtLink
            to="/vault"
            class="px-4 py-2 bg-[#020420] border border-slate-700 hover:border-amber-400 text-amber-300 font-extrabold text-xs rounded-xl transition-all no-underline"
          >
            DKP Vault Ledger
          </NuxtLink>

          <NuxtLink
            to="/nodes"
            class="px-4 py-2 bg-[#020420] border border-slate-700 hover:border-purple-400 text-purple-400 font-extrabold text-xs rounded-xl transition-all"
          >
            DKP Talks Hub
          </NuxtLink>

          <NuxtLink
            to="/tools"
            class="px-4 py-2 bg-[#020420] border border-slate-700 hover:border-sky-400 text-sky-400 font-extrabold text-xs rounded-xl transition-all"
          >
            Developer Tools
          </NuxtLink>

          <NuxtLink
            to="/blog"
            class="px-4 py-2 bg-[#020420] border border-slate-700 hover:border-emerald-400 text-emerald-300 font-extrabold text-xs rounded-xl transition-all"
          >
            DKP Editorial Hub
          </NuxtLink>
        </nav>

        <!-- HEADER CON BADGE SENTINEL -->
        <header class="bg-[#090d16] border border-slate-800 rounded-3xl p-8 sm:p-12 text-center flex flex-col items-center shadow-2xl relative overflow-hidden">
          <div class="absolute top-0 left-1/2 -translate-x-1/2 w-3/4 h-36 bg-emerald-500/10 blur-[110px] rounded-full pointer-events-none"></div>

          <div class="inline-flex items-center gap-3 mb-4 flex-wrap justify-center font-mono relative z-10">
            <span class="bg-emerald-500/15 text-emerald-400 border border-emerald-500/40 text-xs font-extrabold px-3.5 py-1 rounded-full">
              @devkernelpulse/sdk v2.8.2 (MIT) &bull; CLI v2.8.2 (MIT)
            </span>
            <span class="bg-purple-500/15 text-purple-300 border border-purple-500/40 text-xs font-extrabold px-3.5 py-1 rounded-full">
              Sentinel AI v2.8 Active
            </span>
          </div>

          <h2 class="text-3xl sm:text-5xl font-black text-white mb-4 tracking-tight leading-tight relative z-10">
            SDK &amp; CLI <span class="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-sky-400">Integration Center</span>
          </h2>

          <p class="text-slate-400 text-sm sm:text-base mx-auto mb-7 max-w-2xl leading-relaxed relative z-10">
            Porta la potenza della Trinity AI, il Proof-of-Code Vault, l'Editorial Hub e la moderazione Sentinel direttamente nelle tue applicazioni TypeScript/Node.js, pipeline CI/CD e client MCP sotto il namespace ufficiale <code class="text-sky-400 bg-[#020420] px-1.5 py-0.5 rounded font-mono text-xs">@devkernelpulse/sdk</code>.
          </p>

          <div class="bg-[#020420] border border-slate-800 px-4 py-3 rounded-xl inline-flex items-center gap-4 shadow-xl relative z-10 max-w-full overflow-x-auto">
            <code class="text-emerald-400 font-mono text-xs sm:text-sm font-bold whitespace-nowrap">{{ npmInstall }}</code>
            <button
              type="button"
              class="bg-slate-800 hover:bg-slate-700 text-white px-3 py-1.5 rounded-lg text-xs font-mono font-bold cursor-pointer transition-colors whitespace-nowrap"
              @click="copySnippet('install', npmInstall)"
            >
              {{ copiedKey === 'install' ? 'Copiato!' : 'Copia' }}
            </button>
          </div>
        </header>

        <!-- CARATTERISTICHE -->
        <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div class="bg-[#090d16] border border-slate-800 p-6 rounded-2xl shadow-lg">
            <h3 class="text-white text-lg font-extrabold mb-2">Zero-Trust Pure SQL</h3>
            <p class="text-slate-400 text-xs sm:text-sm leading-relaxed m-0">
              Le chiavi API (<code class="text-sky-400 font-mono">dkp_live_...</code>) non vengono mai esposte; validazione hash diretta su Neon PostgreSQL senza latenza ORM.
            </p>
          </div>

          <div class="bg-[#090d16] border border-slate-800 p-6 rounded-2xl shadow-lg">
            <h3 class="text-white text-lg font-extrabold mb-2">Edge &amp; Serverless Ready</h3>
            <p class="text-slate-400 text-xs sm:text-sm leading-relaxed m-0">
              Zero dipendenze native pesanti: compatibile con Vercel Edge, Cloudflare Workers, Nuxt Nitro e qualsiasi runtime moderno TS/JS.
            </p>
          </div>

          <div class="bg-[#090d16] border border-slate-800 p-6 rounded-2xl shadow-lg">
            <h3 class="text-white text-lg font-extrabold mb-2">AI Streaming, Vault &amp; MCP</h3>
            <p class="text-slate-400 text-xs sm:text-sm leading-relaxed m-0">
              Accesso ai modelli Trinity (Flash, Coder, Pro), notarizzazione SHA-256 nel Vault e server MCP dual-era (<code class="text-purple-300 font-mono text-xs">/api/mcp</code>).
            </p>
          </div>
        </div>

        <!-- BANNER DI AVVISO SICUREZZA SENTINEL AI -->
        <section class="bg-gradient-to-br from-purple-500/10 to-[#090d16] border border-purple-500/60 rounded-2xl p-6 shadow-[0_4px_25px_rgba(168,85,247,0.12)]">
          <h3 class="text-purple-300 text-base sm:text-lg font-extrabold mb-1.5">
            Protezione Ecosistema: Pulse Sentinel AI v2.8.2
          </h3>
          <p class="text-slate-300 text-xs sm:text-sm leading-relaxed m-0">
            Ogni chiamata API, comando CLI e richiesta SDK/MCP è monitorata dal nostro <strong class="text-white">Firewall Euristico con analisi SAST/AST</strong> e query Pure SQL parametrizzate. Tentativi di <strong class="text-white">Prompt Injection</strong>, <strong class="text-white">Rate Limit Abuse</strong> o <strong class="text-white">Payload Maliziosi</strong> possono comportare il <strong class="text-rose-400">blocco delle richieste (HTTP 403/429)</strong>, la registrazione nei log Sentinel e la revoca delle chiavi API interessate (con eventuale inserimento dell'IP in blacklist amministrativa, soggetta a revisione e sblocco).
          </p>
        </section>

        <!-- GUIDA INSTALLAZIONE / ACCESSO REST -->
        <section class="bg-[#090d16] border border-slate-800 rounded-2xl p-6 sm:p-8 shadow-xl">
          <h2 class="text-xl sm:text-2xl font-extrabold text-white mb-5 pb-3 border-b border-slate-800">
            1. Selezione Modulo, CLI &amp; Accesso REST/MCP
          </h2>
          <div class="flex gap-2 mb-4 flex-wrap font-mono">
            <button
              type="button"
              @click="activeLang = 'node'"
              :class="['px-4 py-2 rounded-xl border text-xs font-bold cursor-pointer transition-all', activeLang === 'node' ? 'text-emerald-400 border-emerald-500 bg-emerald-500/10' : 'bg-[#020420] border-slate-800 text-slate-400 hover:border-sky-400 hover:text-sky-400']"
            >
              Node.js / TS (MIT)
            </button>
            <button
              type="button"
              @click="activeLang = 'cli'"
              :class="['px-4 py-2 rounded-xl border text-xs font-bold cursor-pointer transition-all', activeLang === 'cli' ? 'text-emerald-400 border-emerald-500 bg-emerald-500/10' : 'bg-[#020420] border-slate-800 text-slate-400 hover:border-sky-400 hover:text-sky-400']"
            >
              CLI &amp; MCP Proxy (MIT)
            </button>
            <button
              type="button"
              @click="activeLang = 'curl'"
              :class="['px-4 py-2 rounded-xl border text-xs font-bold cursor-pointer transition-all', activeLang === 'curl' ? 'text-emerald-400 border-emerald-500 bg-emerald-500/10' : 'bg-[#020420] border-slate-800 text-slate-400 hover:border-sky-400 hover:text-sky-400']"
            >
              cURL (REST / MCP)
            </button>
            <button
              type="button"
              @click="activeLang = 'python'"
              :class="['px-4 py-2 rounded-xl border text-xs font-bold cursor-pointer transition-all', activeLang === 'python' ? 'text-emerald-400 border-emerald-500 bg-emerald-500/10' : 'bg-[#020420] border-slate-800 text-slate-400 hover:border-sky-400 hover:text-sky-400']"
            >
              Python 3 (REST)
            </button>
            <button
              type="button"
              @click="activeLang = 'go'"
              :class="['px-4 py-2 rounded-xl border text-xs font-bold cursor-pointer transition-all', activeLang === 'go' ? 'text-emerald-400 border-emerald-500 bg-emerald-500/10' : 'bg-[#020420] border-slate-800 text-slate-400 hover:border-sky-400 hover:text-sky-400']"
            >
              Go (REST)
            </button>
          </div>

          <div class="bg-[#020420] border border-slate-800 rounded-xl p-4 font-mono text-sky-400 text-xs sm:text-sm overflow-x-auto">
            <pre v-if="activeLang === 'node'" class="m-0"><code>npm install @devkernelpulse/sdk@latest  # Oppure pnpm add / yarn add @devkernelpulse/sdk</code></pre>
            <pre v-if="activeLang === 'cli'" class="m-0"><code>npm install -g @devkernelpulse/cli@latest  # Espone bin: dkp e dkp-mcp (Node.js &gt;= 18.0.0)</code></pre>
            <pre v-if="activeLang === 'curl'" class="m-0 leading-relaxed"><code>{{ curlExample }}</code></pre>
            <pre v-if="activeLang === 'python'" class="m-0 leading-relaxed"><code>{{ pythonExample }}</code></pre>
            <pre v-if="activeLang === 'go'" class="m-0 leading-relaxed"><code>{{ goExample }}</code></pre>
          </div>
        </section>

        <!-- CODICE DI ESEMPIO NODE.JS INTEGRATO -->
        <section class="bg-[#090d16] border border-slate-800 rounded-2xl p-6 sm:p-8 shadow-xl">
          <div class="flex justify-between items-center mb-5 pb-3 border-b border-slate-800 flex-wrap gap-2">
            <h2 class="text-xl sm:text-2xl font-extrabold text-white m-0">
              2. Inizializzazione SDK in Applicazioni Backend
            </h2>
            <button
              type="button"
              @click="copySnippet('sdk-example', sdkMainExample)"
              class="px-3 py-1.5 bg-[#020420] border border-slate-700 hover:border-emerald-400 text-xs font-mono font-bold text-slate-300 hover:text-emerald-400 rounded-lg cursor-pointer transition-colors"
            >
              {{ copiedKey === 'sdk-example' ? 'Codice Copiato!' : 'Copia Esempio' }}
            </button>
          </div>

          <div class="bg-[#020420] border border-slate-800 rounded-xl p-5 font-mono text-sky-400 text-xs sm:text-sm overflow-x-auto">
            <pre class="m-0 leading-relaxed"><code>{{ sdkMainExample }}</code></pre>
          </div>
        </section>

        <!-- SEZIONE DEDICATA AL CLI TOOLKIT E MCP REALE -->
        <section class="bg-[#090d16] border border-slate-800 rounded-2xl p-6 sm:p-8 shadow-xl">
          <h2 class="text-xl sm:text-2xl font-extrabold text-white mb-3 pb-3 border-b border-slate-800">
            3. Comandi Reali CLI &amp; Proxy MCP (<code class="text-sky-400 font-mono text-xl">@devkernelpulse/cli v2.8.2</code>)
          </h2>
          <p class="text-slate-400 text-xs sm:text-sm leading-relaxed mb-6">
            Il pacchetto open-source <strong class="text-emerald-400">MIT</strong> espone esclusivamente i tre comandi di <code class="text-sky-400 bg-[#020420] px-1.5 py-0.5 rounded font-mono">dkp</code> e il proxy stdio-to-HTTP <code class="text-purple-300 bg-[#020420] px-1.5 py-0.5 rounded font-mono">dkp-mcp</code>. Per i dettagli di sicurezza e hardening visita <NuxtLink to="/docs/cli-automation" class="text-sky-400 underline">CLI &amp; Automation Docs</NuxtLink>.
          </p>

          <div class="grid grid-cols-1 md:grid-cols-[250px_1fr] gap-5 bg-[#020420]/60 border border-slate-800 rounded-2xl p-4 sm:p-5">
            <div class="flex flex-col gap-2 font-mono">
              <button
                type="button"
                @click="activeCliCmd = 'status'"
                :class="['px-3.5 py-2.5 rounded-xl border text-left font-bold text-xs cursor-pointer transition-all', activeCliCmd === 'status' ? 'text-emerald-400 border-emerald-500 bg-emerald-500/10' : 'bg-[#020420] border-slate-800 text-slate-400 hover:border-sky-400 hover:text-sky-400']"
              >
                dkp status
              </button>
              <button
                type="button"
                @click="activeCliCmd = 'scan'"
                :class="['px-3.5 py-2.5 rounded-xl border text-left font-bold text-xs cursor-pointer transition-all', activeCliCmd === 'scan' ? 'text-emerald-400 border-emerald-500 bg-emerald-500/10' : 'bg-[#020420] border-slate-800 text-slate-400 hover:border-sky-400 hover:text-sky-400']"
              >
                dkp scan
              </button>
              <button
                type="button"
                @click="activeCliCmd = 'notarize'"
                :class="['px-3.5 py-2.5 rounded-xl border text-left font-bold text-xs cursor-pointer transition-all', activeCliCmd === 'notarize' ? 'text-emerald-400 border-emerald-500 bg-emerald-500/10' : 'bg-[#020420] border-slate-800 text-slate-400 hover:border-sky-400 hover:text-sky-400']"
              >
                dkp notarize &lt;file&gt;
              </button>
              <button
                type="button"
                @click="activeCliCmd = 'mcp'"
                :class="['px-3.5 py-2.5 rounded-xl border text-left font-bold text-xs cursor-pointer transition-all', activeCliCmd === 'mcp' ? 'text-purple-300 border-purple-500 bg-purple-500/10' : 'bg-[#020420] border-slate-800 text-slate-400 hover:border-purple-400 hover:text-purple-300']"
              >
                dkp-mcp (MCP proxy)
              </button>
              <button
                type="button"
                @click="activeCliCmd = 'env'"
                :class="['px-3.5 py-2.5 rounded-xl border text-left font-bold text-xs cursor-pointer transition-all', activeCliCmd === 'env' ? 'text-emerald-400 border-emerald-500 bg-emerald-500/10' : 'bg-[#020420] border-slate-800 text-slate-400 hover:border-sky-400 hover:text-sky-400']"
              >
                Variabili d'ambiente
              </button>
            </div>

            <div class="bg-[#020420] border border-slate-800 rounded-xl p-5 flex flex-col justify-center">
              <div v-if="activeCliCmd === 'status'">
                <h4 class="text-white font-bold text-base mb-1.5">Verifica Stato Gateway &amp; API Key</h4>
                <p class="text-slate-400 text-xs sm:text-sm mb-4 leading-relaxed">Interroga <code class="text-sky-400 font-mono">GET /api/nodes/tree</code> e, se <code class="text-emerald-400 font-mono">DKP_LIVE_API_KEY</code> ha prefisso <code class="font-mono">dkp_live_</code>, la verifica con <code class="text-sky-400 font-mono">POST /api/tools/verify-key</code>:</p>
                <pre class="bg-[#050811] border border-slate-800 p-4 rounded-xl text-emerald-400 font-mono text-xs sm:text-sm m-0 overflow-x-auto"><code>npx -y -p @devkernelpulse/cli dkp status</code></pre>
              </div>

              <div v-if="activeCliCmd === 'scan'">
                <h4 class="text-white font-bold text-base mb-1.5">Trigger Sentinel Cron</h4>
                <p class="text-slate-400 text-xs sm:text-sm mb-4 leading-relaxed">Richiede <code class="text-emerald-400 font-mono">DKP_LIVE_API_KEY</code> (o <code class="font-mono">CRON_SECRET</code>). Chiama <code class="text-sky-400 font-mono">POST /api/sentinel/cron</code>. Per scansioni SAST puntuali di snippet usa <code class="text-purple-300 font-mono">sentinel_scan_code</code> via MCP o <code class="text-sky-400 font-mono">dkp.sentinel.scan()</code> nell'SDK:</p>
                <pre class="bg-[#050811] border border-slate-800 p-4 rounded-xl text-emerald-400 font-mono text-xs sm:text-sm m-0 overflow-x-auto"><code>DKP_LIVE_API_KEY="dkp_live_..." dkp scan</code></pre>
              </div>

              <div v-if="activeCliCmd === 'notarize'">
                <h4 class="text-white font-bold text-base mb-1.5">Digest SHA-256 Locale &amp; Pubblicazione Vault</h4>
                <p class="text-slate-400 text-xs sm:text-sm mb-4 leading-relaxed">Calcola SHA-256 e byte del file locale; con <code class="font-mono text-sky-400">--publish</code> invia il digest a <code class="text-sky-400 font-mono">POST /api/pulse/submit</code> (<code class="font-mono">type: 'show'</code>, <code class="font-mono">notarize: true</code>):</p>
                <pre class="bg-[#050811] border border-slate-800 p-4 rounded-xl text-emerald-400 font-mono text-xs sm:text-sm m-0 overflow-x-auto"><code>dkp notarize docs/IP_DEFENSE_AND_ARCHITECTURE_V2.8.md --publish</code></pre>
              </div>

              <div v-if="activeCliCmd === 'mcp'">
                <h4 class="text-white font-bold text-base mb-1.5">Proxy MCP Dual-Era (<code class="text-purple-300 font-mono">2026-07-28</code> &amp; <code class="text-purple-300 font-mono">2025-11-25</code>)</h4>
                <p class="text-slate-400 text-xs sm:text-sm mb-3 leading-relaxed">Connette client MCP stdio a <code class="text-purple-300 font-mono">https://devkernelpulse.org/api/mcp</code> esponendo <code class="text-purple-300 font-mono">sentinel_scan_code</code> e <code class="text-purple-300 font-mono">sentinel_graphrag_audit</code>:</p>
                <pre class="bg-[#050811] border border-slate-800 p-4 rounded-xl text-sky-400 font-mono text-xs m-0 overflow-x-auto"><code>{{ mcpJsonExample }}</code></pre>
              </div>

              <div v-if="activeCliCmd === 'env'">
                <h4 class="text-white font-bold text-base mb-1.5">Configurazione Hardened</h4>
                <p class="text-slate-400 text-xs sm:text-sm mb-3 leading-relaxed">La CLI impone HTTPS, rifiuta redirect <code class="font-mono">3xx</code> e blocca override di host/flag dal <code class="font-mono">.env</code> locale:</p>
                <pre class="bg-[#050811] border border-slate-800 p-4 rounded-xl text-emerald-400 font-mono text-xs m-0 overflow-x-auto leading-relaxed"><code># dkp
DKP_LIVE_API_KEY / DKP_API_KEY
DKP_BASE_URL / DKP_TIMEOUT_MS
DKP_ALLOW_LOCALHOST / DKP_ALLOW_CUSTOM_HOST

# dkp-mcp
DKP_API_KEY / DKP_MCP_URL / DKP_MCP_TIMEOUT_MS
DKP_MCP_ALLOW_LOCALHOST / DKP_MCP_ALLOW_CUSTOM_HOST</code></pre>
              </div>
            </div>
          </div>
        </section>

        <!-- SERVIZI GRATUITI VS SERVIZI SAAS -->
        <section class="bg-[#090d16] border border-emerald-500/35 rounded-2xl p-6 sm:p-8 shadow-xl space-y-6">
          <div class="border-b border-slate-800 pb-4">
            <span class="text-[11px] font-mono font-extrabold uppercase tracking-wider text-emerald-400">
              Accesso &amp; Chiavi API (dkp_live_...)
            </span>
            <h2 class="text-xl sm:text-2xl font-extrabold text-white mt-1 mb-2">
              Servizi Gratuiti vs Servizi SaaS: Sentinel Scan, OpenUI Studio &amp; BEMYAGENT.md
            </h2>
            <p class="text-slate-400 text-xs sm:text-sm leading-relaxed m-0">
              L'SDK espone sia servizi base/pubblici (lettura ledger, verifica hash SHA-256 e audit SAST leggero con quota contenuta) sia i servizi SaaS dedicati che richiedono una chiave attiva <code class="text-emerald-400 font-mono">dkp_live_...</code> generata dalla tua Dashboard (<NuxtLink to="/user/dashboard?tab=api" class="text-cyan-400 underline">API Console</NuxtLink>).
            </p>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div class="bg-[#020420] border border-slate-800 rounded-2xl p-5 space-y-2">
              <div class="flex items-center justify-between">
                <strong class="text-white text-sm">Servizi Free / Public</strong>
                <span class="px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-mono font-bold">Quota Base</span>
              </div>
              <p class="text-slate-400 leading-relaxed m-0">
                Include <code class="text-cyan-300">dkp.vault.verify()</code>, <code class="text-cyan-300">dkp.vault.verifySafetyProof()</code>, <code class="text-cyan-300">dkp.vault.getLedger()</code>, lettura articoli <code class="text-cyan-300">dkp.blog.getPost()</code> e scansione SAST base con rate limit limitato.
              </p>
            </div>

            <div class="bg-[#020420] border border-emerald-500/40 rounded-2xl p-5 space-y-2">
              <div class="flex items-center justify-between">
                <strong class="text-emerald-300 text-sm">Servizi SaaS (Chiave dkp_live_...)</strong>
                <span class="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/40 font-mono font-bold">SAAS KEY</span>
              </div>
              <p class="text-slate-300 leading-relaxed m-0">
                Obbligatoria per <code class="text-emerald-300">dkp.sentinel.scan()</code> ad alta quota con Scan Attestation SHA-256, <code class="text-purple-300">dkp.openui.generate()</code>, <code class="text-purple-300">dkp.openui.notarizeProof()</code>, server MCP <code class="text-purple-300">/api/mcp</code> e telemetria <code class="text-emerald-300">dkp.openui.bemyAgentWorkspace()</code> (protocollo <code class="text-white">BEMYAGENT.md</code> / TTEV).
              </p>
            </div>
          </div>

          <div class="bg-[#020420] border border-slate-800 rounded-xl p-4 font-mono text-xs text-sky-400 overflow-x-auto">
            <pre class="m-0 leading-relaxed"><code>// Come usare Sentinel Scan + OpenUI Studio + BEMYAGENT.md con chiave dkp_live_...
const scan = await dkp.sentinel.scan({
  code: snippetToAudit,
  language: 'typescript',
  filename: 'service.ts',
  useAi: false // opt-in: true invia fino a 6.000 caratteri a OpenRouter
})
console.log('Scan Attestation Block:', scan.data?.vaultProof?.blockNumber)

const uiStream = await dkp.openui.generate({
  model: 'dkp-coder',
  prompt: 'Crea una card di stato Sentinel con Tailwind CSS'
})

// Verifica stato protocollo BEMYAGENT.md e tracce TTEV / Sentinelle
const bemy = await dkp.openui.bemyAgentWorkspace()
console.log('Protocollo:', bemy.protocol, 'Milestones:', bemy.workMilestones)</code></pre>
          </div>
        </section>

        <!-- CTA FOOTER -->
        <div class="text-center bg-gradient-to-b from-[#090d16] to-[#020420] border border-slate-800 p-8 sm:p-12 rounded-3xl shadow-xl">
          <h3 class="text-white text-2xl sm:text-3xl font-black mb-3">Pronto per scalare le tue architetture?</h3>
          <p class="text-slate-400 mb-7 text-sm sm:text-base max-w-xl mx-auto">
            Ottieni la tua API Key dalla Dashboard, sblocca la Trinity AI, collega il server MCP e integra @devkernelpulse/sdk nel tuo stack.
          </p>
          <div class="flex flex-wrap justify-center gap-3 font-mono text-xs">
            <NuxtLink to="/user/dashboard?tab=api" class="px-6 py-3 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold rounded-xl transition-all shadow-[0_0_20px_rgba(16,185,129,0.3)]">
              Genera una API Key DKP
            </NuxtLink>
            <NuxtLink to="/shop" class="px-6 py-3 bg-purple-500/15 border border-purple-500/40 hover:border-purple-400 text-purple-300 font-extrabold rounded-xl transition-all">Piani SaaS &amp; Crediti Shop</NuxtLink>
            <NuxtLink to="/docs/api" class="px-6 py-3 bg-[#020420] border border-slate-700 hover:border-sky-400 text-sky-400 font-extrabold rounded-xl transition-all">
              API Reference v2.8
            </NuxtLink>
            <NuxtLink to="/docs/cli-automation" class="px-6 py-3 bg-[#020420] border border-slate-700 hover:border-purple-400 text-purple-400 font-extrabold rounded-xl transition-all">
              Guida CLI &amp; MCP
            </NuxtLink>
          </div>
        </div>
      </div>
    </div>
    <!-- CIRCUITO DKP ADS + ACQUISTA SPAZIO (ORIZZONTALE) -->
    <DkpAdsWidget
      placement="feedInline"
      layout="horizontal"
      :limit="3"
      :show-advertise-link="true"
    />
  </DkpLayout>
</template>