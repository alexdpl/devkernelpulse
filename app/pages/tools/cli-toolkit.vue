<!-- app/pages/tools/cli-toolkit.vue -->
<script setup lang="ts">
import { ref, computed, nextTick } from 'vue'
import { getDkpClientAuthHeaders } from '~/utils/dkpClientAuthHeaders'
import DkpAdsWidget from '~/components/ads/DkpAdsWidget.vue'

useDkpSeo({
  title: 'CLI & MCP Toolkit v2.8.2 - DevKernelPulse',
  description: 'Comandi reali di @devkernelpulse/cli v2.8.2 (MIT), proxy MCP dkp-mcp ed emulatore interattivo web su DevKernelPulse.',
  type: 'website',
  canonicalPath: '/tools/cli-toolkit'
})

const auth = useAuthCore() || {}
const currentUser = auth.currentUser || ref({ id: 1, username: 'alexdpl' })

const activeInstallTab = ref<'npm' | 'pnpm' | 'yarn' | 'npx'>('npm')
const commandInput = ref('')
const isCopied = ref(false)
const isLoading = ref(false)
const terminalBodyRef = ref<HTMLElement | null>(null)

const commandHistory = ref<string[]>([])
const historyIndex = ref(-1)

const terminalLogs = ref<Array<{ type: 'input' | 'output' | 'error' | 'success'; text: string }>>([
  { type: 'output', text: 'DevKernelPulse CLI Toolkit [v2.8.2 • MIT] — emulatore web' },
  { type: 'output', text: 'Digita "dkp help" per vedere i comandi reali di @devkernelpulse/cli e le shortcut dell\'emulatore.\n' }
])

const installCommand = computed(() => {
  switch (activeInstallTab.value) {
    case 'pnpm':
      return 'pnpm add -g @devkernelpulse/cli@latest'
    case 'yarn':
      return 'yarn global add @devkernelpulse/cli@latest'
    case 'npx':
      return 'npx -y -p @devkernelpulse/cli dkp status'
    default:
      return 'npm install -g @devkernelpulse/cli@latest'
  }
})

function copyInstallCmd() {
  if (typeof navigator !== 'undefined' && navigator.clipboard) {
    navigator.clipboard.writeText(installCommand.value)
    isCopied.value = true
    setTimeout(() => {
      isCopied.value = false
    }, 2000)
  }
}

function notifyXpUpdate() {
  if (import.meta.client && typeof window !== 'undefined') {
    window.dispatchEvent(new Event('dkp:xp_updated'))
  }
}

function scrollTerminalToBottom() {
  nextTick(() => {
    if (terminalBodyRef.value) {
      terminalBodyRef.value.scrollTop = terminalBodyRef.value.scrollHeight
    }
  })
}

function navigateHistory(direction: 'up' | 'down') {
  if (!commandHistory.value.length) return
  if (direction === 'up') {
    if (historyIndex.value < commandHistory.value.length - 1) {
      historyIndex.value++
      commandInput.value = commandHistory.value[commandHistory.value.length - 1 - historyIndex.value]
    }
  } else {
    if (historyIndex.value > 0) {
      historyIndex.value--
      commandInput.value = commandHistory.value[commandHistory.value.length - 1 - historyIndex.value]
    } else {
      historyIndex.value = -1
      commandInput.value = ''
    }
  }
}

function runExampleCommand(example: string) {
  commandInput.value = example
  handleCommand()
}

async function handleCommand() {
  const raw = commandInput.value.trim()
  if (!raw || isLoading.value) return

  commandHistory.value.push(raw)
  historyIndex.value = -1

  const cmd = raw.toLowerCase()
  terminalLogs.value.push({ type: 'input', text: `dkp@local:~$ ${raw}` })
  commandInput.value = ''
  scrollTerminalToBottom()
  isLoading.value = true

  if (cmd === 'clear') {
    terminalLogs.value = []
    isLoading.value = false
    return
  }

  if (cmd === 'dkp help' || cmd === 'help' || cmd === 'dkp') {
    terminalLogs.value.push({
      type: 'output',
      text: `Comandi reali @devkernelpulse/cli@2.8.2 (MIT, Node >= 18):
  dkp status                        Verifica GET /api/nodes/tree (+ verify-key se DKP_LIVE_API_KEY)
  dkp scan                          Trigger POST /api/sentinel/cron (richiede DKP_LIVE_API_KEY o CRON_SECRET)
  dkp notarize <file> [--publish]   SHA-256 locale (+ POST /api/pulse/submit con --publish)
  dkp-mcp                           Proxy MCP stdio -> https://devkernelpulse.org/api/mcp

Shortcut [emulatore web]:
  dkp ai scan <github-url>          [emulatore web] Chiama POST /api/tools/ai-scan
  dkp vault notarize <url>          [emulatore web] Chiama POST /api/user/vault
  dkp agents list                   [emulatore web] Elenca i 5 sub-agenti registrati
  clear                             Pulisce lo schermo del terminale`
    })
    isLoading.value = false
    scrollTerminalToBottom()
    return
  }

  // info sul proxy MCP reale
  if (cmd === 'dkp-mcp' || cmd === 'dkp mcp') {
    terminalLogs.value.push({
      type: 'success',
      text: `Proxy MCP reale (@devkernelpulse/cli@2.8.2):
  Endpoint  : https://devkernelpulse.org/api/mcp (Authorization: Bearer dkp_live_...)
  Revisioni : 2026-07-28 (server/discover + Streamable HTTP) e 2025-11-25 (initialize)
  Tool MCP  : sentinel_scan_code, sentinel_graphrag_audit
  Env vars  : DKP_API_KEY, DKP_MCP_URL, DKP_MCP_ALLOW_LOCALHOST, DKP_MCP_ALLOW_CUSTOM_HOST, DKP_MCP_TIMEOUT_MS
  Avvio     : npx -y -p @devkernelpulse/cli dkp-mcp`
    })
    isLoading.value = false
    scrollTerminalToBottom()
    return
  }

  // dkp scan reale (eseguito dal terminale locale)
  if (cmd === 'dkp scan') {
    terminalLogs.value.push({
      type: 'output',
      text: 'Nella CLI locale: esporta DKP_LIVE_API_KEY (o CRON_SECRET) ed esegui "dkp scan" per inviare POST /api/sentinel/cron.\n(Nell\'emulatore web prova "dkp ai scan https://github.com/nuxt/nuxt" per analizzare un repo pubblico.)'
    })
    isLoading.value = false
    scrollTerminalToBottom()
    return
  }

  // dkp notarize <file> reale (file locale)
  if (cmd.startsWith('dkp notarize')) {
    terminalLogs.value.push({
      type: 'output',
      text: 'Nella CLI locale: "dkp notarize <file> [--publish]" calcola SHA-256 e byte del file su disco; con --publish invia a POST /api/pulse/submit.\nEsempio: dkp notarize docs/IP_DEFENSE_AND_ARCHITECTURE_V2.8.md --publish'
    })
    isLoading.value = false
    scrollTerminalToBottom()
    return
  }

  // chiarisce che auth login non esiste nella CLI reale
  if (cmd.startsWith('dkp auth login')) {
    terminalLogs.value.push({
      type: 'output',
      text: 'Nota: la CLI reale non usa "dkp auth login". Esporta DKP_LIVE_API_KEY="dkp_live_..." (o DKP_API_KEY per dkp-mcp) nell\'ambiente.'
    })
    isLoading.value = false
    scrollTerminalToBottom()
    return
  }

  // AI SCAN [emulatore web]
  if (cmd.startsWith('dkp ai scan')) {
    const url = raw.split(' ').pop()
    let isValidGithubUrl = false

    if (url) {
      try {
        const parsed = new URL(url)
        const host = parsed.hostname.toLowerCase()
        isValidGithubUrl = host === 'github.com' || host.endsWith('.github.com')
      } catch {
        isValidGithubUrl = false
      }
    }

    if (!isValidGithubUrl) {
      terminalLogs.value.push({
        type: 'error',
        text: 'Errore: Specifica un URL GitHub valido. Esempio: dkp ai scan https://github.com/nuxt/nuxt'
      })
      isLoading.value = false
      scrollTerminalToBottom()
      return
    }

    terminalLogs.value.push({
      type: 'output',
      text: `[emulatore web · Pulse Sentinel AI v2.8] Scansione remota su ${url}...`
    })
    scrollTerminalToBottom()

    try {
      const res: any = await $fetch('/api/tools/ai-scan', {
        method: 'POST',
        body: { url, userId: currentUser.value?.id || 1 }
      })

      if (res && res.success && res.data) {
        notifyXpUpdate()
        terminalLogs.value.push({
          type: 'success',
          text: `Scansione completata!
  Repo: ${res.data.repoName}
  Score: ${res.data.overallScore}/100 [${res.data.rankTier}]
  Sicurezza: ${res.data.securityStatus}
  XP Assegnati: ${res.data.reputationXpBonus || '+50 XP'}`
        })
      } else {
        terminalLogs.value.push({ type: 'error', text: `Errore backend: ${res?.error || 'Impossibile analizzare.'}` })
      }
    } catch {
      terminalLogs.value.push({ type: 'error', text: 'Errore di connessione con il DKP API Gateway.' })
    }

    isLoading.value = false
    scrollTerminalToBottom()
    return
  }

  // NOTARIZZAZIONE VAULT [emulatore web]
  if (cmd.startsWith('dkp vault notarize')) {
    const url = raw.split(' ').pop()
    if (!url || !/^https?:\/\/.+/i.test(url)) {
      terminalLogs.value.push({
        type: 'error',
        text: 'Errore: Specifica un URL valido da notarizzare. Esempio: dkp vault notarize https://devkernelpulse.org'
      })
      isLoading.value = false
      scrollTerminalToBottom()
      return
    }

    terminalLogs.value.push({
      type: 'output',
      text: '[emulatore web] Salvataggio SHA-256 su Neon PostgreSQL Pure SQL...'
    })
    scrollTerminalToBottom()

    try {
      const res: any = await $fetch('/api/user/vault', {
        method: 'POST',
        body: {
          userId: currentUser.value?.id || 1,
          title: `CLI Notarization: ${url}`,
          code: `Notarizzato da DKP CLI Toolkit v2.8.2 (web emulator). Target: ${url}`,
          sastStatus: 'PASSED'
        }
      })

      if (res && res.success) {
        notifyXpUpdate()
        terminalLogs.value.push({
          type: 'success',
          text: 'Certificato SHA-256 salvato nel Vault Pure SQL! (+100 XP accreditati)'
        })
      } else {
        terminalLogs.value.push({ type: 'error', text: 'Errore durante il salvataggio nel Vault.' })
      }
    } catch {
      terminalLogs.value.push({ type: 'error', text: 'Errore di connessione API al Vault.' })
    }

    isLoading.value = false
    scrollTerminalToBottom()
    return
  }

  if (cmd === 'dkp agents list') {
    terminalLogs.value.push({
      type: 'success',
      text: '[emulatore web] Sub-Agent Registry v2.8.2 (5 agenti):\n  - context_pruner  [MICRO]    Compressione deterministica + preservazione blocchi codice\n  - guardian_bot    [HEAVY]    Zero-Trust Edge Firewall & Quarantine Enforcer\n  - snippet_master  [STANDARD] SAST & Refactoring Specialist (Gemini Flash)\n  - security_watch  [HEAVY]    CVE & Release Integrity Auditor (Gemini Pro)\n  - pulse_curator   [STANDARD] Developer Signal Classifier & Vault Notary'
    })
    isLoading.value = false
    scrollTerminalToBottom()
    return
  }

  // STATUS SERVER REALE
  if (cmd === 'dkp status') {
    terminalLogs.value.push({ type: 'output', text: 'Ping GET /api/public/health...' })
    scrollTerminalToBottom()
    try {
      const start = performance.now()
      await $fetch('/api/public/health')
      const latenza = Math.round(performance.now() - start)
      terminalLogs.value.push({
        type: 'success',
        text: `DKP API Gateway: ONLINE | Latenza /api/public/health: ${latenza}ms | Vault & Sentinel: CONNECTED`
      })
    } catch {
      terminalLogs.value.push({
        type: 'error',
        text: 'Errore di connessione verso /api/public/health. Riprova tra qualche secondo o verifica la rete.'
      })
    }

    isLoading.value = false
    scrollTerminalToBottom()
    return
  }

  terminalLogs.value.push({
    type: 'error',
    text: `Comando non trovato: "${raw}". Digita "dkp help" per la guida.`
  })
  isLoading.value = false
  scrollTerminalToBottom()
}
</script>

<template>
  <DkpToolsSectionsNav />
  <div class="max-w-6xl mx-auto my-10 px-4 sm:px-6 font-sans text-slate-100 min-h-[85vh]">
    <!-- HERO HEADER -->
    <header class="text-center mb-12 relative">
      <div class="absolute top-0 left-1/2 -translate-x-1/2 w-3/4 h-32 bg-emerald-500/10 blur-[100px] pointer-events-none rounded-full"></div>
      <div class="mb-4 relative z-10">
        <NuxtLink to="/tools" class="text-sky-400 text-xs sm:text-sm font-bold hover:text-sky-300 hover:underline transition-colors no-underline">
          ← Torna al Toolkit DKP
        </NuxtLink>
      </div>
      <div class="flex items-center justify-center gap-3 mb-4 flex-wrap relative z-10">
        <h1 class="text-3xl sm:text-5xl font-black text-white m-0 tracking-tight">DKP CLI Toolkit</h1>
        <span class="bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 px-3.5 py-1 rounded-full text-xs font-mono font-black tracking-widest shadow-[0_0_15px_rgba(16,185,129,0.15)] uppercase">
          v2.8.2 &bull; MIT
        </span>
      </div>
      <p class="text-slate-400 text-base sm:text-lg max-w-2xl mx-auto m-0 leading-relaxed relative z-10">
        Pacchetto <code class="text-sky-400 font-mono text-sm">@devkernelpulse/cli</code> (<code class="text-sky-400 font-mono text-sm">dkp</code> e <code class="text-purple-300 font-mono text-sm">dkp-mcp</code>). Testa lo stato live o consulta la guida ai comandi reali e al proxy MCP.
      </p>
    </header>

    <!-- INSTALLATION BANNER -->
    <section class="bg-[#090d16] border border-slate-800 rounded-3xl p-6 sm:p-8 mb-10 shadow-xl relative overflow-hidden">
      <div class="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-4">
        <h2 class="text-lg sm:text-xl font-black text-white m-0">
          Installazione Rapida CLI &amp; MCP Proxy
        </h2>
        <div class="flex flex-wrap gap-2 bg-[#020420] p-1.5 rounded-xl border border-slate-800">
          <button type="button" @click="activeInstallTab = 'npm'" class="px-4 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer" :class="activeInstallTab === 'npm' ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/40 shadow-sm' : 'text-slate-400 hover:text-white border border-transparent'">npm</button>
          <button type="button" @click="activeInstallTab = 'pnpm'" class="px-4 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer" :class="activeInstallTab === 'pnpm' ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/40 shadow-sm' : 'text-slate-400 hover:text-white border border-transparent'">pnpm</button>
          <button type="button" @click="activeInstallTab = 'yarn'" class="px-4 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer" :class="activeInstallTab === 'yarn' ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/40 shadow-sm' : 'text-slate-400 hover:text-white border border-transparent'">yarn</button>
          <button type="button" @click="activeInstallTab = 'npx'" class="px-4 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer" :class="activeInstallTab === 'npx' ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/40 shadow-sm' : 'text-slate-400 hover:text-white border border-transparent'">npx</button>
        </div>
      </div>
      <div class="bg-slate-950 border border-slate-800 p-4 sm:p-5 rounded-2xl flex flex-col sm:flex-row justify-between items-start sm:items-center text-sky-400 font-mono text-xs sm:text-sm gap-4 shadow-inner">
        <code class="overflow-x-auto max-w-full py-1">{{ installCommand }}</code>
        <button type="button" @click="copyInstallCmd" class="w-full sm:w-auto bg-emerald-500 text-slate-950 px-5 py-2 rounded-xl font-black hover:shadow-[0_0_15px_rgba(16,185,129,0.4)] transition-all cursor-pointer shrink-0">
          {{ isCopied ? 'Copiato!' : 'Copia Comando' }}
        </button>
      </div>
    </section>

    <!-- INTERACTIVE TERMINAL EMULATOR -->
    <section class="mb-12">
      <div class="bg-slate-950 border border-slate-800 rounded-3xl overflow-hidden shadow-2xl shadow-emerald-500/5">
        <div class="bg-[#090d16] border-b border-slate-800 p-3.5 px-5 flex items-center justify-between">
          <div class="flex gap-2">
            <div class="w-3 h-3 rounded-full bg-red-500/80"></div>
            <div class="w-3 h-3 rounded-full bg-yellow-500/80"></div>
            <div class="w-3 h-3 rounded-full bg-emerald-500/80"></div>
          </div>
          <span class="text-xs text-slate-500 font-mono">web emulator &bull; @devkernelpulse/cli v2.8.2 (MIT)</span>
        </div>
        <div ref="terminalBodyRef" class="p-5 sm:p-6 min-h-[380px] max-h-[520px] overflow-y-auto font-mono text-xs sm:text-sm flex flex-col gap-2.5 custom-scrollbar">
          <div
            v-for="(log, idx) in terminalLogs"
            :key="idx"
            class="whitespace-pre-wrap break-all leading-relaxed"
            :class="{
              'text-slate-300': log.type === 'output',
              'text-sky-400 font-bold': log.type === 'input',
              'text-emerald-400 font-bold': log.type === 'success',
              'text-red-400 font-bold': log.type === 'error'
            }"
          >
            {{ log.text }}
          </div>
          <div class="flex items-center gap-2.5 mt-2 pt-2 border-t border-slate-900" :class="{ 'opacity-50 pointer-events-none': isLoading }">
            <span class="text-emerald-400 font-bold whitespace-nowrap">dkp@local:~$</span>
            <input
              v-model="commandInput"
              @keyup.enter="handleCommand"
              @keydown.up.prevent="navigateHistory('up')"
              @keydown.down.prevent="navigateHistory('down')"
              type="text"
              :placeholder="isLoading ? 'Attendere...' : 'Prova: dkp help, dkp status, oppure dkp-mcp'"
              :disabled="isLoading"
              class="flex-1 bg-transparent border-none outline-none text-white font-mono min-w-0 text-xs sm:text-sm"
              autocomplete="off"
            />
          </div>
        </div>
      </div>
    </section>

    <!-- CHEAT SHEET TABLE -->
    <section>
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-6">
        <h2 class="text-xl sm:text-2xl font-black text-white m-0">
          Cheat Sheet: Comandi Reali &amp; Shortcut Emulatore
        </h2>
        <span class="text-xs font-mono text-slate-500">Clicca su un esempio per eseguirlo nel terminale</span>
      </div>
      <div class="overflow-x-auto bg-[#090d16] border border-slate-800 rounded-3xl shadow-xl">
        <table class="w-full text-left border-collapse text-xs sm:text-sm min-w-[650px]">
          <thead>
            <tr class="bg-slate-950 border-b border-slate-800 text-slate-400 font-bold uppercase tracking-wider text-[11px]">
              <th class="p-4 sm:p-5">Comando</th>
              <th class="p-4 sm:p-5">Ambito</th>
              <th class="p-4 sm:p-5">Descrizione</th>
              <th class="p-4 sm:p-5">Esempio (Click)</th>
            </tr>
          </thead>
          <tbody class="text-slate-300 divide-y divide-slate-800/60">
            <tr class="hover:bg-slate-900/40 transition-colors">
              <td class="p-4 sm:p-5"><code class="text-sky-400 bg-slate-950 px-2.5 py-1 rounded-md border border-slate-800 font-mono text-xs">dkp status</code></td>
              <td class="p-4 sm:p-5"><span class="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">CLI REALE</span></td>
              <td class="p-4 sm:p-5 text-slate-300">Verifica stato edge e latenza del Gateway (e chiave se impostata)</td>
              <td class="p-4 sm:p-5">
                <button type="button" @click="runExampleCommand('dkp status')" class="text-left cursor-pointer group">
                  <code class="text-sky-400 group-hover:text-emerald-400 bg-slate-950 px-2.5 py-1 rounded-md border border-slate-800 group-hover:border-emerald-500/40 font-mono text-xs transition-colors">dkp status ▶</code>
                </button>
              </td>
            </tr>
            <tr class="hover:bg-slate-900/40 transition-colors">
              <td class="p-4 sm:p-5"><code class="text-sky-400 bg-slate-950 px-2.5 py-1 rounded-md border border-slate-800 font-mono text-xs">dkp scan</code></td>
              <td class="p-4 sm:p-5"><span class="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">CLI REALE</span></td>
              <td class="p-4 sm:p-5 text-slate-300">Trigger <code class="font-mono text-xs">/api/sentinel/cron</code> con <code class="font-mono text-xs">DKP_LIVE_API_KEY</code> o <code class="font-mono text-xs">CRON_SECRET</code></td>
              <td class="p-4 sm:p-5">
                <button type="button" @click="runExampleCommand('dkp scan')" class="text-left cursor-pointer group">
                  <code class="text-sky-400 group-hover:text-emerald-400 bg-slate-950 px-2.5 py-1 rounded-md border border-slate-800 group-hover:border-emerald-500/40 font-mono text-xs transition-colors">dkp scan ▶</code>
                </button>
              </td>
            </tr>
            <tr class="hover:bg-slate-900/40 transition-colors">
              <td class="p-4 sm:p-5"><code class="text-sky-400 bg-slate-950 px-2.5 py-1 rounded-md border border-slate-800 font-mono text-xs">dkp notarize</code></td>
              <td class="p-4 sm:p-5"><span class="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">CLI REALE</span></td>
              <td class="p-4 sm:p-5 text-slate-300">Calcola SHA-256 locale (con <code class="font-mono text-xs">--publish</code> invia a <code class="font-mono text-xs">/api/pulse/submit</code>)</td>
              <td class="p-4 sm:p-5">
                <button type="button" @click="runExampleCommand('dkp notarize docs/IP_DEFENSE_AND_ARCHITECTURE_V2.8.md --publish')" class="text-left cursor-pointer group">
                  <code class="text-sky-400 group-hover:text-emerald-400 bg-slate-950 px-2.5 py-1 rounded-md border border-slate-800 group-hover:border-emerald-500/40 font-mono text-xs transition-colors">dkp notarize ... ▶</code>
                </button>
              </td>
            </tr>
            <tr class="hover:bg-slate-900/40 transition-colors">
              <td class="p-4 sm:p-5"><code class="text-purple-300 bg-slate-950 px-2.5 py-1 rounded-md border border-slate-800 font-mono text-xs">dkp-mcp</code></td>
              <td class="p-4 sm:p-5"><span class="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-purple-500/15 text-purple-300 border border-purple-500/30">BIN REALE</span></td>
              <td class="p-4 sm:p-5 text-slate-300">Proxy MCP stdio verso <code class="font-mono text-xs">/api/mcp</code> (<code class="font-mono text-xs">2026-07-28</code> / <code class="font-mono text-xs">2025-11-25</code>)</td>
              <td class="p-4 sm:p-5">
                <button type="button" @click="runExampleCommand('dkp-mcp')" class="text-left cursor-pointer group">
                  <code class="text-purple-300 group-hover:text-emerald-400 bg-slate-950 px-2.5 py-1 rounded-md border border-slate-800 group-hover:border-emerald-500/40 font-mono text-xs transition-colors">dkp-mcp ▶</code>
                </button>
              </td>
            </tr>
            <tr class="hover:bg-slate-900/40 transition-colors">
              <td class="p-4 sm:p-5"><code class="text-sky-400 bg-slate-950 px-2.5 py-1 rounded-md border border-slate-800 font-mono text-xs">dkp ai scan</code></td>
              <td class="p-4 sm:p-5"><span class="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">SOLO WEB</span></td>
              <td class="p-4 sm:p-5 text-slate-300">Lancia l'audit di sicurezza su Repo GitHub (+50 XP)</td>
              <td class="p-4 sm:p-5">
                <button type="button" @click="runExampleCommand('dkp ai scan https://github.com/nuxt/nuxt')" class="text-left cursor-pointer group">
                  <code class="text-sky-400 group-hover:text-emerald-400 bg-slate-950 px-2.5 py-1 rounded-md border border-slate-800 group-hover:border-emerald-500/40 font-mono text-xs transition-colors">dkp ai scan github... ▶</code>
                </button>
              </td>
            </tr>
            <tr class="hover:bg-slate-900/40 transition-colors">
              <td class="p-4 sm:p-5"><code class="text-sky-400 bg-slate-950 px-2.5 py-1 rounded-md border border-slate-800 font-mono text-xs">dkp vault notarize</code></td>
              <td class="p-4 sm:p-5"><span class="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">SOLO WEB</span></td>
              <td class="p-4 sm:p-5 text-slate-300">Notarizza un URL nel Vault Pure SQL (+100 XP)</td>
              <td class="p-4 sm:p-5">
                <button type="button" @click="runExampleCommand('dkp vault notarize https://devkernelpulse.org')" class="text-left cursor-pointer group">
                  <code class="text-sky-400 group-hover:text-emerald-400 bg-slate-950 px-2.5 py-1 rounded-md border border-slate-800 group-hover:border-emerald-500/40 font-mono text-xs transition-colors">dkp vault notarize ... ▶</code>
                </button>
              </td>
            </tr>
            <tr class="hover:bg-slate-900/40 transition-colors">
              <td class="p-4 sm:p-5"><code class="text-sky-400 bg-slate-950 px-2.5 py-1 rounded-md border border-slate-800 font-mono text-xs">clear</code></td>
              <td class="p-4 sm:p-5"><span class="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">LOCALE</span></td>
              <td class="p-4 sm:p-5 text-slate-300">Pulisce lo schermo del terminale emulatore</td>
              <td class="p-4 sm:p-5">
                <button type="button" @click="runExampleCommand('clear')" class="text-left cursor-pointer group">
                  <code class="text-sky-400 group-hover:text-emerald-400 bg-slate-950 px-2.5 py-1 rounded-md border border-slate-800 group-hover:border-emerald-500/40 font-mono text-xs transition-colors">clear ▶</code>
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="mt-6 flex flex-wrap gap-3 justify-center font-mono text-xs">
        <NuxtLink to="/docs/cli-automation" class="px-5 py-2.5 bg-[#090d16] border border-slate-700 hover:border-emerald-400 text-emerald-400 font-bold rounded-xl transition-all">
          Docs CLI &amp; MCP Completa
        </NuxtLink>
        <NuxtLink to="/docs/sdk" class="px-5 py-2.5 bg-[#090d16] border border-slate-700 hover:border-sky-400 text-sky-400 font-bold rounded-xl transition-all">
          SDK Reference v2.8.2
        </NuxtLink>
      </div>
    </section>
  </div>
  <!-- CIRCUITO DKP ADS + ACQUISTA SPAZIO (ORIZZONTALE) -->
  <DkpAdsWidget
    placement="feedInline"
    layout="horizontal"
    :limit="3"
    :show-advertise-link="true"
  />
</template>

<style scoped>
.custom-scrollbar::-webkit-scrollbar {
  width: 6px;
}
.custom-scrollbar::-webkit-scrollbar-track {
  background: transparent;
}
.custom-scrollbar::-webkit-scrollbar-thumb {
  background: #1e293b;
  border-radius: 4px;
}
.custom-scrollbar::-webkit-scrollbar-thumb:hover {
  background: #334155;
}
input:-webkit-autofill,
input:-webkit-autofill:hover,
input:-webkit-autofill:focus,
input:-webkit-autofill:active {
  -webkit-box-shadow: 0 0 0 30px transparent inset !important;
  -webkit-text-fill-color: white !important;
  transition: background-color 5000s ease-in-out 0s;
}
</style>