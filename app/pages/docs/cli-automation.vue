<!-- app/pages/docs/cli-automation.vue -->
<script setup lang="ts">
import { ref } from 'vue'
import DkpAdsWidget from '~/components/ads/DkpAdsWidget.vue'

const { getMainUrl, getMailUrl, getApiUrl } = useDomain()

const copiedKey = ref<string | null>(null)
function copyCmd(key: string, text: string) {
  if (typeof navigator !== 'undefined' && navigator.clipboard) {
    navigator.clipboard.writeText(text)
    copiedKey.value = key
    setTimeout(() => { copiedKey.value = null }, 2000)
  }
}

const installSnippet = `# NPM (globale)
npm install -g @devkernelpulse/cli@latest

# PNPM (globale)
pnpm add -g @devkernelpulse/cli@latest

# Esecuzione diretta senza installazione globale
npx -y -p @devkernelpulse/cli dkp status

# Esecuzione nativa nel repository (cli/dkp.mjs)
pnpm dkp status
pnpm dkp notarize docs/IP_DEFENSE_AND_ARCHITECTURE_V2.8.md --publish`

const envSnippet = `# PowerShell
$env:DKP_LIVE_API_KEY = "dkp_live_..."
$env:DKP_BASE_URL = "https://devkernelpulse.org"

# bash / zsh
export DKP_LIVE_API_KEY="dkp_live_..."
export DKP_BASE_URL="https://devkernelpulse.org"`

const mcpConfigSnippet = `{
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

const ciSnippet = `name: DKP CLI Check
on: [push]

jobs:
  dkp-status:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '22'
      - name: Check gateway & API key
        env:
          DKP_LIVE_API_KEY: \${{ secrets.DKP_LIVE_API_KEY }}
        run: npx -y -p @devkernelpulse/cli@2.8.2 dkp status
      - name: Compute release SHA-256 digest
        run: npx -y -p @devkernelpulse/cli@2.8.2 dkp notarize package.json`

useDkpSeo({
  title: 'CLI, Automation & MCP Docs - DevKernelPulse',
  description: "Guida ufficiale a @devkernelpulse/cli v2.8.2 (MIT), variabili d'ambiente hardened e proxy MCP dkp-mcp su DevKernelPulse.",
  type: 'website',
  canonicalPath: '/docs/cli-automation'
})
</script>

<template>
  <DkpLayout
    title="Docs - CLI, Automation & MCP"
    subtitle="Comandi reali dkp, variabili d'ambiente hardened e server MCP"
    :hide-section-header="true"
    :show-sidebar-ads="true"
  >
    <div class="min-h-screen bg-[#020420] text-slate-100 px-4 sm:px-6 py-10 pb-20 font-sans">
      <div class="max-w-5xl mx-auto flex flex-col gap-8">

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

        <!-- HERO HEADER -->
        <header class="bg-[#090d16] border border-slate-800 rounded-3xl p-8 sm:p-12 text-center shadow-2xl relative overflow-hidden">
          <div class="absolute top-0 left-1/2 -translate-x-1/2 w-3/4 h-36 bg-emerald-500/10 blur-[110px] rounded-full pointer-events-none"></div>

          <div class="mb-4 relative z-10 flex flex-wrap justify-center gap-2">
            <span class="inline-flex items-center gap-2 bg-emerald-500/15 text-emerald-400 border border-emerald-500/50 px-4 py-1.5 rounded-full text-xs font-mono font-extrabold tracking-wider shadow-[0_0_15px_rgba(16,185,129,0.2)]">
              @devkernelpulse/cli v2.8.2 &bull; MIT LICENSE
            </span>
            <span class="inline-flex items-center gap-2 bg-purple-500/15 text-purple-300 border border-purple-500/40 px-4 py-1.5 rounded-full text-xs font-mono font-extrabold tracking-wider">
              bin: dkp &bull; dkp-mcp
            </span>
          </div>

          <h1 class="text-3xl sm:text-5xl font-black text-white mb-4 tracking-tight relative z-10">
            DKP CLI &amp; <span class="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-sky-400">MCP Proxy</span>
          </h1>

          <p class="text-slate-400 max-w-2xl mx-auto text-sm sm:text-base leading-relaxed relative z-10">
            Riferimento ufficiale per <code class="text-sky-400 bg-[#020420] px-1.5 py-0.5 rounded font-mono text-xs">cli/dkp.mjs</code> e <code class="text-purple-300 bg-[#020420] px-1.5 py-0.5 rounded font-mono text-xs">dkp-mcp</code>: controlla lo stato del gateway, esegui trigger Sentinel, calcola digest SHA-256 locali e collega client AI al server MCP.
          </p>
        </header>

        <div class="flex flex-col gap-6">

          <!-- SEZIONE 1: PREREQUISITI E INSTALLAZIONE -->
          <section class="bg-[#090d16] border border-slate-800 rounded-2xl p-6 sm:p-8 shadow-xl">
            <h2 class="text-xl sm:text-2xl font-extrabold text-white mb-4 pb-3 border-b border-slate-800">
              1. Prerequisiti &amp; Installazione
            </h2>
            <p class="text-slate-400 text-sm sm:text-base leading-relaxed mb-4">
              Il pacchetto <strong class="text-white">@devkernelpulse/cli@2.8.2</strong> (licenza <strong class="text-emerald-400">MIT</strong>) richiede <strong class="text-emerald-400">Node.js &gt;= 18.0.0</strong> (consigliati <strong class="text-emerald-400">20.x</strong> o <strong class="text-emerald-400">22.x LTS</strong>) ed espone due eseguibili: <code class="text-sky-400 bg-[#020420] px-1.5 py-0.5 rounded font-mono text-xs">dkp</code> e <code class="text-purple-300 bg-[#020420] px-1.5 py-0.5 rounded font-mono text-xs">dkp-mcp</code>.
            </p>

            <div class="bg-[#020420] border border-slate-800 rounded-xl overflow-hidden mb-4">
              <div class="bg-[#0d1322] px-4 py-2 border-b border-slate-800 flex justify-between items-center font-mono text-xs">
                <span class="text-slate-400">bash / zsh / PowerShell</span>
                <button
                  type="button"
                  @click="copyCmd('install', installSnippet)"
                  class="text-slate-300 hover:text-emerald-400 cursor-pointer"
                >
                  {{ copiedKey === 'install' ? 'Copiato!' : 'Copia' }}
                </button>
              </div>
              <pre class="p-4 m-0 overflow-x-auto"><code class="font-mono text-sky-400 text-xs sm:text-sm leading-relaxed">{{ installSnippet }}</code></pre>
            </div>

            <p class="text-xs sm:text-sm text-slate-400 m-0 leading-relaxed">
              <strong class="text-slate-200">Verifica installazione:</strong> usa <code class="text-emerald-400 bg-[#020420] px-1.5 py-0.5 rounded font-mono">npm list -g @devkernelpulse/cli</code> oppure lancia <code class="text-emerald-400 bg-[#020420] px-1.5 py-0.5 rounded font-mono">npx -y -p @devkernelpulse/cli dkp</code> per stampare la riga d'uso. Il flag <code class="text-slate-300 font-mono">--version</code> non è implementato in <code class="text-slate-300 font-mono">cli/dkp.mjs</code>.
            </p>
          </section>

          <!-- SEZIONE 2: AUTENTICAZIONE E GUARDRAIL DI SICUREZZA -->
          <section class="bg-[#090d16] border border-slate-800 rounded-2xl p-6 sm:p-8 shadow-xl">
            <h2 class="text-xl sm:text-2xl font-extrabold text-white mb-4 pb-3 border-b border-slate-800">
              2. Autenticazione, Variabili d'Ambiente &amp; Guardrail
            </h2>
            <p class="text-slate-400 text-sm sm:text-base leading-relaxed mb-4">
              La CLI non usa sessioni interattive locali su keychain né comandi <code class="text-slate-300 font-mono text-xs">auth login</code>: legge la chiave API dalle variabili d'ambiente (<code class="text-emerald-400 bg-[#020420] px-1.5 py-0.5 rounded font-mono text-xs">DKP_LIVE_API_KEY</code> o <code class="text-emerald-400 bg-[#020420] px-1.5 py-0.5 rounded font-mono text-xs">DKP_API_KEY</code>) e, lato admin per <code class="text-sky-400 font-mono text-xs">dkp scan</code>, supporta anche <code class="text-slate-300 font-mono text-xs">CRON_SECRET</code>.
            </p>

            <div class="bg-[#020420] border border-slate-800 rounded-xl overflow-hidden mb-5">
              <div class="bg-[#0d1322] px-4 py-2 border-b border-slate-800 flex justify-between items-center font-mono text-xs">
                <span class="text-slate-400">env setup</span>
                <button
                  type="button"
                  @click="copyCmd('env', envSnippet)"
                  class="text-slate-300 hover:text-emerald-400 cursor-pointer"
                >
                  {{ copiedKey === 'env' ? 'Copiato!' : 'Copia' }}
                </button>
              </div>
              <pre class="p-4 m-0 overflow-x-auto"><code class="font-mono text-sky-400 text-xs sm:text-sm leading-relaxed">{{ envSnippet }}</code></pre>
            </div>

            <div class="overflow-x-auto mb-5">
              <table class="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr class="border-b border-slate-800 text-slate-400 font-mono uppercase text-[11px]">
                    <th class="py-2.5 pr-4">Variabile (<code class="text-slate-300">dkp</code>)</th>
                    <th class="py-2.5">Comportamento</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-800/60 text-slate-300">
                  <tr>
                    <td class="py-2.5 pr-4 font-mono text-emerald-400">DKP_LIVE_API_KEY / DKP_API_KEY</td>
                    <td class="py-2.5">Chiave Bearer (<code class="font-mono text-xs">dkp_live_...</code>) inviata come <code class="font-mono text-xs">Authorization</code> e <code class="font-mono text-xs">x-api-key</code>.</td>
                  </tr>
                  <tr>
                    <td class="py-2.5 pr-4 font-mono text-emerald-400">DKP_BASE_URL</td>
                    <td class="py-2.5">Default <code class="font-mono text-xs">https://devkernelpulse.org</code>. Accetta solo HTTPS verso host ufficiali DevKernelPulse salvo override espliciti.</td>
                  </tr>
                  <tr>
                    <td class="py-2.5 pr-4 font-mono text-emerald-400">DKP_ALLOW_LOCALHOST</td>
                    <td class="py-2.5">Se <code class="font-mono text-xs">true</code>, consente HTTP verso <code class="font-mono text-xs">localhost</code>, <code class="font-mono text-xs">127.0.0.1</code> o <code class="font-mono text-xs">::1</code>.</td>
                  </tr>
                  <tr>
                    <td class="py-2.5 pr-4 font-mono text-emerald-400">DKP_ALLOW_CUSTOM_HOST</td>
                    <td class="py-2.5">Se <code class="font-mono text-xs">true</code>, abilita override HTTPS verso un host custom (con warning su stderr).</td>
                  </tr>
                  <tr>
                    <td class="py-2.5 pr-4 font-mono text-emerald-400">DKP_TIMEOUT_MS</td>
                    <td class="py-2.5">Timeout richiesta in ms (default <code class="font-mono text-xs">30000</code>, range valido <code class="font-mono text-xs">1000..120000</code>).</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <p class="text-xs sm:text-sm text-slate-300 bg-amber-500/10 border border-amber-500/35 rounded-xl p-4 mb-5 leading-relaxed">
              <strong class="text-amber-300">Hardening attivo:</strong> i redirect HTTP <code class="font-mono text-xs">3xx</code> vengono rifiutati (<code class="font-mono text-xs">redirect: 'manual'</code>), le credenziali nell'URL sono bloccate e un eventuale file <code class="font-mono text-xs">.env</code> nella directory corrente non può sovrascrivere <code class="font-mono text-xs">DKP_BASE_URL</code>, <code class="font-mono text-xs">DKP_ALLOW_LOCALHOST</code>, <code class="font-mono text-xs">DKP_ALLOW_CUSTOM_HOST</code>, <code class="font-mono text-xs">DKP_MCP_URL</code>, <code class="font-mono text-xs">DKP_MCP_ALLOW_LOCALHOST</code> o <code class="font-mono text-xs">DKP_MCP_ALLOW_CUSTOM_HOST</code>.
            </p>

            <h4 class="text-base font-bold text-slate-200 mb-3">Endpoint di Riferimento</h4>
            <ul class="flex flex-col gap-2.5 m-0 p-0 list-none">
              <li class="text-xs sm:text-sm text-slate-300 bg-[#020420] p-3.5 rounded-xl border border-slate-800 flex justify-between items-center flex-wrap gap-2">
                <strong>Main Portal:</strong>
                <code class="text-emerald-400 font-mono font-bold bg-emerald-500/10 px-2.5 py-1 rounded">{{ getMainUrl() }}</code>
              </li>
              <li class="text-xs sm:text-sm text-slate-300 bg-[#020420] p-3.5 rounded-xl border border-slate-800 flex justify-between items-center flex-wrap gap-2">
                <strong>API Gateway:</strong>
                <code class="text-emerald-400 font-mono font-bold bg-emerald-500/10 px-2.5 py-1 rounded">{{ getApiUrl() }}</code>
              </li>
              <li class="text-xs sm:text-sm text-slate-300 bg-[#020420] p-3.5 rounded-xl border border-slate-800 flex justify-between items-center flex-wrap gap-2">
                <strong>Server MCP (produzione):</strong>
                <code class="text-purple-300 font-mono font-bold bg-purple-500/10 px-2.5 py-1 rounded">https://devkernelpulse.org/api/mcp</code>
              </li>
              <li class="text-xs sm:text-sm text-slate-300 bg-[#020420] p-3.5 rounded-xl border border-slate-800 flex justify-between items-center flex-wrap gap-2">
                <strong>Mail Server &amp; Notifiche:</strong>
                <code class="text-emerald-400 font-mono font-bold bg-emerald-500/10 px-2.5 py-1 rounded">{{ getMailUrl() }}</code>
              </li>
            </ul>
          </section>

          <!-- SEZIONE 3: COMANDI REALI cli/dkp.mjs -->
          <section class="bg-[#090d16] border border-slate-800 rounded-2xl p-6 sm:p-8 shadow-xl">
            <h2 class="text-xl sm:text-2xl font-extrabold text-white mb-4 pb-3 border-b border-slate-800">
              3. Comandi Reali <code class="text-sky-400 font-mono">dkp</code> (<code class="text-slate-400 font-mono text-base">cli/dkp.mjs</code>)
            </h2>
            <p class="text-slate-400 text-sm sm:text-base leading-relaxed mb-6">
              Di seguito sono elencati esclusivamente i comandi implementati nel binario <code class="text-sky-400 font-mono text-xs">dkp</code> di <strong class="text-white">@devkernelpulse/cli@2.8.2</strong>. Per analisi SAST su singoli snippet o query GraphRAG usa invece il server <a href="#mcp" class="text-purple-300 underline">MCP</a> oppure <NuxtLink to="/docs/sdk" class="text-emerald-400 underline">@devkernelpulse/sdk</NuxtLink>.
            </p>

            <div class="flex flex-col gap-4">
              <!-- status -->
              <div class="bg-[#020420]/80 p-5 rounded-xl border border-slate-800 border-l-4 border-l-emerald-400">
                <div class="flex justify-between items-center mb-2 flex-wrap gap-2">
                  <strong class="text-emerald-400 font-mono text-sm sm:text-base">dkp status</strong>
                  <span class="text-[10px] font-mono font-black px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 uppercase">
                    EDGE &amp; KEY CHECK
                  </span>
                </div>
                <p class="text-xs sm:text-sm text-slate-400 mb-3 leading-relaxed">
                  Interroga <code class="text-slate-200 font-mono text-xs">GET /api/nodes/tree</code> misurando la latenza di risposta; se è esportata una chiave con prefisso <code class="text-slate-200 font-mono text-xs">dkp_live_</code>, la verifica inoltre tramite <code class="text-slate-200 font-mono text-xs">POST /api/tools/verify-key</code>.
                </p>
                <code class="block font-mono text-xs text-sky-400 bg-black/70 p-3 rounded-lg border border-slate-800/80">dkp status</code>
              </div>

              <!-- scan -->
              <div class="bg-[#020420]/80 p-5 rounded-xl border border-slate-800 border-l-4 border-l-purple-400">
                <div class="flex justify-between items-center mb-2 flex-wrap gap-2">
                  <strong class="text-emerald-400 font-mono text-sm sm:text-base">dkp scan</strong>
                  <span class="text-[10px] font-mono font-black px-2 py-0.5 rounded bg-purple-500/15 text-purple-300 border border-purple-500/30 uppercase">
                    SENTINEL CRON TRIGGER
                  </span>
                </div>
                <p class="text-xs sm:text-sm text-slate-400 mb-3 leading-relaxed">
                  Richiede <code class="text-slate-200 font-mono text-xs">DKP_LIVE_API_KEY</code> (o <code class="text-slate-200 font-mono text-xs">CRON_SECRET</code>). Invia <code class="text-slate-200 font-mono text-xs">POST /api/sentinel/cron</code> con <code class="text-slate-200 font-mono text-xs">{ triggerSource: "dkp-cli-v2.8" }</code> e stampa HTTP status e risposta JSON.
                </p>
                <code class="block font-mono text-xs text-sky-400 bg-black/70 p-3 rounded-lg border border-slate-800/80">dkp scan</code>
              </div>

              <!-- notarize -->
              <div class="bg-[#020420]/80 p-5 rounded-xl border border-slate-800 border-l-4 border-l-sky-400">
                <div class="flex justify-between items-center mb-2 flex-wrap gap-2">
                  <strong class="text-emerald-400 font-mono text-sm sm:text-base">dkp notarize &lt;file&gt; [--publish]</strong>
                  <span class="text-[10px] font-mono font-black px-2 py-0.5 rounded bg-sky-500/15 text-sky-400 border border-sky-500/30 uppercase">
                    SHA-256 VAULT NOTARY
                  </span>
                </div>
                <p class="text-xs sm:text-sm text-slate-400 mb-3 leading-relaxed">
                  Calcola in locale l'hash SHA-256 e la dimensione in byte del file indicato. Con il flag opzionale <code class="text-slate-200 font-mono text-xs">--publish</code> invia il digest a <code class="text-slate-200 font-mono text-xs">POST /api/pulse/submit</code> con <code class="text-slate-200 font-mono text-xs">type: "show"</code> e <code class="text-slate-200 font-mono text-xs">notarize: true</code>.
                </p>
                <code class="block font-mono text-xs text-sky-400 bg-black/70 p-3 rounded-lg border border-slate-800/80">dkp notarize docs/IP_DEFENSE_AND_ARCHITECTURE_V2.8.md --publish</code>
              </div>
            </div>
          </section>

          <!-- SEZIONE 4: MCP SERVER & dkp-mcp -->
          <section id="mcp" class="bg-[#090d16] border border-purple-500/40 rounded-2xl p-6 sm:p-8 shadow-xl">
            <h2 class="text-xl sm:text-2xl font-extrabold text-white mb-4 pb-3 border-b border-slate-800">
              4. Proxy Locale <code class="text-purple-300 font-mono">dkp-mcp</code> &amp; Server MCP (<code class="text-emerald-400 font-mono">/api/mcp</code>)
            </h2>
            <p class="text-slate-400 text-sm sm:text-base leading-relaxed mb-4">
              L'endpoint MCP di produzione <code class="text-purple-300 bg-[#020420] px-1.5 py-0.5 rounded font-mono text-xs">https://devkernelpulse.org/api/mcp</code> richiede <code class="text-emerald-400 bg-[#020420] px-1.5 py-0.5 rounded font-mono text-xs">Authorization: Bearer dkp_live_...</code> (risponde <code class="text-rose-400 font-mono text-xs">401</code> senza token) e supporta entrambe le revisioni del protocollo: <strong class="text-white">2026-07-28</strong> (<code class="font-mono text-xs">server/discover</code> + header Streamable HTTP <code class="font-mono text-xs">MCP-Protocol-Version</code>, <code class="font-mono text-xs">Mcp-Method</code>, <code class="font-mono text-xs">Mcp-Name</code>) e legacy <strong class="text-white">2025-11-25</strong> (<code class="font-mono text-xs">initialize</code>).
            </p>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-5">
              <div class="bg-[#020420] border border-slate-800 rounded-xl p-4">
                <strong class="text-purple-300 font-mono text-xs sm:text-sm block mb-1">sentinel_scan_code</strong>
                <p class="text-slate-400 text-xs leading-relaxed m-0">
                  Esegue analisi statica e verifica di sicurezza sul codice passato dall'agente MCP.
                </p>
              </div>
              <div class="bg-[#020420] border border-slate-800 rounded-xl p-4">
                <strong class="text-purple-300 font-mono text-xs sm:text-sm block mb-1">sentinel_graphrag_audit</strong>
                <p class="text-slate-400 text-xs leading-relaxed m-0">
                  Audit contestuale GraphRAG attraverso il server MCP autenticato con chiave <code class="font-mono text-xs">dkp_live_...</code>.
                </p>
              </div>
            </div>

            <h4 class="text-sm sm:text-base font-bold text-slate-200 mb-2">Variabili d'ambiente dedicate a <code class="text-purple-300 font-mono">dkp-mcp</code></h4>
            <p class="text-xs sm:text-sm text-slate-400 mb-4 font-mono bg-[#020420] border border-slate-800 rounded-xl p-3.5 leading-relaxed">
              DKP_API_KEY &bull; DKP_MCP_URL &bull; DKP_MCP_ALLOW_LOCALHOST &bull; DKP_MCP_ALLOW_CUSTOM_HOST &bull; DKP_MCP_TIMEOUT_MS
            </p>

            <div class="bg-[#020420] border border-slate-800 rounded-xl overflow-hidden">
              <div class="bg-[#0d1322] px-4 py-2 border-b border-slate-800 flex justify-between items-center font-mono text-xs">
                <span class="text-slate-400">mcpServers config (stdio proxy)</span>
                <button
                  type="button"
                  @click="copyCmd('mcp', mcpConfigSnippet)"
                  class="text-slate-300 hover:text-emerald-400 cursor-pointer"
                >
                  {{ copiedKey === 'mcp' ? 'Copiato!' : 'Copia' }}
                </button>
              </div>
              <pre class="p-4 m-0 overflow-x-auto"><code class="font-mono text-sky-400 text-xs sm:text-sm leading-relaxed">{{ mcpConfigSnippet }}</code></pre>
            </div>
          </section>

          <!-- SEZIONE 5: AUTOMAZIONE CI/CD -->
          <section class="bg-[#090d16] border border-slate-800 rounded-2xl p-6 sm:p-8 shadow-xl">
            <h2 class="text-xl sm:text-2xl font-extrabold text-white mb-4 pb-3 border-b border-slate-800">
              5. Integrazione CI/CD (GitHub Actions)
            </h2>
            <p class="text-slate-400 text-sm leading-relaxed mb-4">
              Esempio minimale con i comandi reali di <code class="text-sky-400 font-mono text-xs">@devkernelpulse/cli@2.8.2</code> per verificare connettività/chiave e calcolare il digest SHA-256 in pipeline:
            </p>
            <div class="bg-[#020420] border border-slate-800 rounded-xl overflow-hidden">
              <div class="bg-[#0d1322] px-4 py-2 border-b border-slate-800 flex justify-between items-center font-mono text-xs">
                <span class="text-slate-400">.github/workflows/dkp-check.yml</span>
                <button
                  type="button"
                  @click="copyCmd('ci', ciSnippet)"
                  class="text-slate-300 hover:text-emerald-400 cursor-pointer"
                >
                  {{ copiedKey === 'ci' ? 'Copiato!' : 'Copia' }}
                </button>
              </div>
              <pre class="p-4 m-0 overflow-x-auto"><code class="font-mono text-sky-400 text-xs sm:text-sm leading-relaxed">{{ ciSnippet }}</code></pre>
            </div>
          </section>

          <!-- SEZIONE 6: TROUBLESHOOTING -->
          <section class="bg-slate-900/40 border border-slate-700/80 rounded-2xl p-6">
            <h3 class="text-base font-extrabold text-slate-200 mb-3">Troubleshooting &amp; Diagnostica</h3>
            <ul class="flex flex-col gap-2 text-xs sm:text-sm text-slate-400 leading-relaxed m-0 pl-5 list-disc">
              <li><code class="text-rose-400 font-mono">401 Unauthorized</code>: verifica che <code class="text-emerald-400 font-mono">DKP_LIVE_API_KEY</code> (o <code class="text-emerald-400 font-mono">DKP_API_KEY</code> per <code class="font-mono">dkp-mcp</code>) non sia scaduta o revocata dalla <NuxtLink to="/user/dashboard?tab=api" class="text-sky-400 underline">API Console</NuxtLink>.</li>
              <li><code class="text-amber-300 font-mono">ERRORE configurazione</code> su URL/host: controlla che l'endpoint sia HTTPS su host ufficiale oppure esporta esplicitamente <code class="font-mono text-slate-200">DKP_ALLOW_LOCALHOST=true</code> / <code class="font-mono text-slate-200">DKP_ALLOW_CUSTOM_HOST=true</code> (non nel <code class="font-mono text-slate-200">.env</code> locale).</li>
              <li><code class="text-rose-400 font-mono">Redirect HTTP 3xx rifiutato</code>: imposta direttamente l'URL canonico finale (<code class="font-mono text-slate-200">https://devkernelpulse.org</code> o <code class="font-mono text-slate-200">https://devkernelpulse.org/api/mcp</code>).</li>
              <li>Uso rapido senza argomenti: esegui <code class="text-sky-400 font-mono">dkp</code> per stampare la sintassi <code class="font-mono text-slate-200">Uso: dkp &lt;status | scan | notarize &lt;file&gt; [--publish]&gt; (proxy MCP: dkp-mcp)</code>.</li>
            </ul>
          </section>

        </div>

        <!-- FOOTER LINK -->
        <div class="flex flex-wrap justify-between items-center gap-4 pt-6 border-t border-slate-800 font-mono text-xs">
          <NuxtLink to="/tools/cli-toolkit" class="text-sky-400 hover:text-emerald-400 font-bold transition-colors">
            Apri CLI Toolkit Playground
          </NuxtLink>
          <div class="flex flex-wrap gap-4">
            <NuxtLink to="/docs/sdk" class="text-purple-300 hover:underline font-bold">
              SDK Docs v2.8.2
            </NuxtLink>
            <NuxtLink to="/docs/api" class="text-emerald-400 hover:underline font-bold">
              API Reference v2.8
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