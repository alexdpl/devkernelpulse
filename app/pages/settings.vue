<!-- app/pages/settings.vue -->
<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import DkpAdsWidget from '~/components/ads/DkpAdsWidget.vue'

useDkpSeo({
  title: 'Impostazioni Kernel, API Keys & Sentinel Network — DevKernelPulse v2.8.0',
  description:
    'Gestisci le tue chiavi API dkp_live_..., verifica lo stato del Sentinel Network (DocKeeper, ArchGuard, Ruflo Ready), accedi alla SDK v1.2.0 e configura le preferenze del Kernel v2.8.0.',
  noindex: true,
  canonicalPath: '/settings'
})

const { currentUser } = useAuthCore()

const liveApiKey = ref('')
const keyPlan = ref('FREE')
const keyLoading = ref(false)
const showFullKey = ref(false)
const copiedKey = ref(false)
const feedbackMsg = ref('')

const prefs = ref({
  sentinelAutoReview: true,
  vaultAutoNotarize: true,
  explorerSessionPassthrough: true,
  mailDigestEnabled: true
})

const maskedApiKey = computed(() => {
  if (!liveApiKey.value) return ''
  if (showFullKey.value) return liveApiKey.value
  return `${liveApiKey.value.slice(0, 13)}••••••••••••••••${liveApiKey.value.slice(-4)}`
})

async function loadExplorerKey() {
  if (!import.meta.client) return
  keyLoading.value = true
  try {
    const res: any = await $fetch('/api/user/explorer-key', {
      headers: typeof getDkpClientAuthHeaders === 'function' ? getDkpClientAuthHeaders() : {}
    }).catch(() => null)
    if (res?.authenticated && res?.apiKey) {
      liveApiKey.value = String(res.apiKey)
      keyPlan.value = String(res.plan || 'DEVELOPER LIVE').toUpperCase()
    }
  } finally {
    keyLoading.value = false
  }
}

async function copyApiKey() {
  if (!liveApiKey.value || !import.meta.client) return
  try {
    await navigator.clipboard.writeText(liveApiKey.value)
    copiedKey.value = true
    setTimeout(() => { copiedKey.value = false }, 2200)
  } catch {}
}

function savePreferences() {
  if (import.meta.client) {
    localStorage.setItem('dkp_kernel_prefs_v267', JSON.stringify(prefs.value))
  }
  feedbackMsg.value = 'Preferenze Kernel v2.8.0 sincronizzate con successo.'
  setTimeout(() => { feedbackMsg.value = '' }, 3200)
}

onMounted(() => {
  if (import.meta.client) {
    try {
      const saved = localStorage.getItem('dkp_kernel_prefs_v267')
      if (saved) prefs.value = { ...prefs.value, ...JSON.parse(saved) }
    } catch {}
  }
  loadExplorerKey()
})
</script>

<template>
  <DkpLayout
    title="API Keys, Sentinel Status & Settings"
    subtitle="Gestione chiavi dkp_live_..., integrazioni AI Sentinel Network© e documentazione SDK v1.2.0"
    :show-sidebar-ads="true"
  >
    <div class="max-w-5xl mx-auto py-6 pb-20 px-4 sm:px-6 flex flex-col gap-6 font-sans">

      <!-- HEADER STATO KERNEL -->
      <section class="bg-[#080e1e] border border-cyan-500/30 rounded-3xl p-6 sm:p-8 shadow-xl flex flex-col gap-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 font-mono text-xs font-extrabold">
              KERNEL v2.8.0-PURE-SQL-NEXT
            </span>
            <span class="px-3 py-1 rounded-full bg-violet-500/15 border border-violet-500/35 text-violet-300 font-mono text-xs font-extrabold">
              SENTINEL NETWORK© ONLINE
            </span>
          </div>
          <span class="font-mono text-xs text-slate-400">
            Account: <strong class="text-white">{{ currentUser?.username || 'Guest Developer' }}</strong>
          </span>
        </div>

        <h1 class="text-2xl sm:text-3xl font-black text-white m-0">
          Centro Configurazione <span class="text-cyan-300">API Keys &amp; AI Sentinels</span>
        </h1>
        <p class="text-xs sm:text-sm text-slate-300 leading-relaxed m-0">
          Configura le tue chiavi live <code class="text-emerald-400 font-mono">dkp_live_...</code> per autenticare il
          <strong class="text-cyan-300">Nexus API Explorer©</strong>, lo <strong class="text-emerald-400">SDK v1.2.0</strong> e gli agenti autonomi del
          <strong class="text-violet-300">Sentinel Network©</strong> governati dal contratto <code class="text-amber-300 font-mono">BEMYAGENT.md</code>.
        </p>

        <div v-if="feedbackMsg" class="bg-emerald-500/15 border border-emerald-400/50 text-emerald-300 font-mono text-xs font-bold px-4 py-2.5 rounded-xl">
          {{ feedbackMsg }}
        </div>
      </section>

      <!-- SEZIONE 1: GESTIONE API KEYS (dkp_live_...) -->
      <section class="bg-[#090d16] border border-amber-500/35 rounded-2xl p-6 sm:p-7 shadow-xl flex flex-col gap-4">
        <div class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800">
          <div>
            <span class="font-mono text-[11px] font-bold text-amber-400 uppercase">AUTHENTICATION &amp; GATEWAY</span>
            <h2 class="text-lg sm:text-xl font-extrabold text-white m-0 mt-0.5">
              DKP Live API Keys (<code>dkp_live_...</code>)
            </h2>
          </div>
          <span class="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/35 text-amber-300 font-mono text-xs font-extrabold">
            TIER: {{ keyPlan }}
          </span>
        </div>

        <div v-if="keyLoading" class="font-mono text-xs text-cyan-400 animate-pulse py-3">
          Sincronizzazione chiave live con NeonDB Pure SQL...
        </div>

        <div v-else-if="liveApiKey" class="bg-[#020420] border border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div class="font-mono text-xs break-all">
            <div class="text-[10px] text-slate-400 uppercase mb-1">Chiave Attiva Sessione &amp; Explorer</div>
            <code class="text-emerald-400 font-bold text-sm">{{ maskedApiKey }}</code>
          </div>

          <div class="flex items-center gap-2 shrink-0 font-mono text-xs">
            <button
              type="button"
              @click="showFullKey = !showFullKey"
              class="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-bold cursor-pointer"
            >
              {{ showFullKey ? 'Nascondi' : 'Mostra' }}
            </button>
            <button
              type="button"
              @click="copyApiKey"
              class="px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold border-none cursor-pointer"
            >
              {{ copiedKey ? 'Copiata!' : 'Copia Key' }}
            </button>
          </div>
        </div>

        <div v-else class="bg-[#020420] border border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p class="text-xs text-slate-300 m-0">
            Accedi con il tuo account DevKernelPulse oppure attiva un piano nello Shop per generare e gestire le tue chiavi <code class="text-emerald-400 font-mono">dkp_live_...</code> con metering Pure SQL.
          </p>
          <div class="flex items-center gap-2 shrink-0 font-mono text-xs">
            <NuxtLink to="/login" class="px-3.5 py-2 rounded-xl bg-cyan-500/20 border border-cyan-500/40 text-cyan-300 font-extrabold no-underline">
              Accedi
            </NuxtLink>
            <NuxtLink to="/shop" class="px-3.5 py-2 rounded-xl bg-amber-500 text-slate-950 font-extrabold no-underline">
              Ottieni API Key
            </NuxtLink>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2.5 pt-1 font-mono text-xs">
          <NuxtLink
            to="/tools/nexus-api-explorer"
            class="px-3.5 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-300 font-extrabold no-underline"
          >
            Testa nel Nexus API Explorer© &rarr;
          </NuxtLink>
          <NuxtLink
            to="/user/dashboard?tab=api"
            class="px-3.5 py-2 rounded-xl bg-[#020420] hover:border-amber-400 border border-slate-700 text-slate-200 font-bold no-underline"
          >
            Console API &amp; Telemetria &rarr;
          </NuxtLink>
        </div>
      </section>

      <!-- SEZIONE 2: STATO SENTINEL NETWORK© & INTEGRAZIONI AI -->
      <section class="bg-[#090d16] border border-violet-500/35 rounded-2xl p-6 sm:p-7 shadow-xl flex flex-col gap-4">
        <div class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800">
          <div>
            <span class="font-mono text-[11px] font-bold text-violet-400 uppercase">AUTONOMOUS MULTI-AGENT MESH</span>
            <h2 class="text-lg sm:text-xl font-extrabold text-white m-0 mt-0.5">
              Stato Sentinel Network© &amp; Integrazioni AI
            </h2>
          </div>
          <span class="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 font-mono text-[11px] font-extrabold">
            3 SENTINELS ACTIVE &bull; RUFLO ARCHITECTURE READY
          </span>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div class="bg-[#020420] border border-amber-500/30 rounded-xl p-4 flex flex-col gap-1.5">
            <div class="flex items-center justify-between font-mono text-xs">
              <span class="text-amber-300 font-extrabold">DocKeeper</span>
              <span class="text-emerald-400 font-bold">ONLINE</span>
            </div>
            <p class="text-xs text-slate-400 m-0 leading-relaxed">
              Audit automatico su code block, pacchetti EOL e tutorial in Blog e DKP Talks.
            </p>
          </div>

          <div class="bg-[#020420] border border-violet-500/30 rounded-xl p-4 flex flex-col gap-1.5">
            <div class="flex items-center justify-between font-mono text-xs">
              <span class="text-violet-300 font-extrabold">ArchGuard</span>
              <span class="text-emerald-400 font-bold">ONLINE</span>
            </div>
            <p class="text-xs text-slate-400 m-0 leading-relaxed">
              Verifica pattern Pure SQL, sicurezza XSS/Injection e isolamento RBAC (<code class="text-slate-200">can_modify_core_db = FALSE</code>).
            </p>
          </div>

          <div class="bg-[#020420] border border-cyan-500/30 rounded-xl p-4 flex flex-col gap-1.5">
            <div class="flex items-center justify-between font-mono text-xs">
              <span class="text-cyan-300 font-extrabold">Ruflo Swarm Bridge</span>
              <span class="text-cyan-400 font-bold">KERNEL 2.7 NEXT</span>
            </div>
            <p class="text-xs text-slate-400 m-0 leading-relaxed">
              Orchestratore TypeScript multi-agente integrato con chiavi <code class="text-emerald-400">dkp_live_...</code> e <code class="text-amber-300">BEMYAGENT.md</code>.
            </p>
          </div>
        </div>

        <!-- PREFERENZE OPERATIVE -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
          <label class="bg-[#020420] border border-slate-800 rounded-xl p-3.5 flex items-center justify-between gap-3 cursor-pointer">
            <div>
              <div class="text-xs font-bold text-white">Nexus Session Passthrough</div>
              <div class="text-[11px] text-slate-400">Inoltra automaticamente sessione e chiave live nell'API Explorer.</div>
            </div>
            <input v-model="prefs.explorerSessionPassthrough" type="checkbox" class="accent-emerald-400 w-4 h-4" />
          </label>

          <label class="bg-[#020420] border border-slate-800 rounded-xl p-3.5 flex items-center justify-between gap-3 cursor-pointer">
            <div>
              <div class="text-xs font-bold text-white">Sentinel Peer Review Alerts</div>
              <div class="text-[11px] text-slate-400">Ricevi suggerimenti tecnici automatici su thread e articoli.</div>
            </div>
            <input v-model="prefs.sentinelAutoReview" type="checkbox" class="accent-emerald-400 w-4 h-4" />
          </label>
        </div>

        <div class="flex justify-end">
          <button
            type="button"
            @click="savePreferences"
            class="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-mono text-xs font-extrabold border-none cursor-pointer"
          >
            Salva Preferenze Kernel
          </button>
        </div>
      </section>

      <!-- SEZIONE 3: DOCUMENTAZIONE SDK, API & CONTRACT -->
      <section class="bg-[#090d16] border border-slate-800 rounded-2xl p-6 shadow-xl flex flex-col gap-4">
        <h2 class="text-base sm:text-lg font-extrabold text-white m-0 font-mono">
          Documentazione Ufficiale SDK, API &amp; Protocolli
        </h2>
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 font-mono text-xs">
          <NuxtLink to="/docs/sdk" class="bg-[#020420] border border-emerald-500/35 hover:border-emerald-400 rounded-xl p-4 no-underline flex flex-col gap-1 transition-all">
            <span class="text-emerald-400 font-extrabold">@devkernelpulse/sdk &rarr;</span>
            <span class="text-slate-400 text-[11px]">Guida client TypeScript/Node v1.2.0</span>
          </NuxtLink>
          <NuxtLink to="/docs/api" class="bg-[#020420] border border-cyan-500/35 hover:border-cyan-400 rounded-xl p-4 no-underline flex flex-col gap-1 transition-all">
            <span class="text-cyan-300 font-extrabold">REST API Reference &rarr;</span>
            <span class="text-slate-400 text-[11px]">Endpoint v2.8.0 &amp; Nexus Explorer</span>
          </NuxtLink>
          <NuxtLink to="/docs/BEMYAGENT.md" class="bg-[#020420] border border-violet-500/35 hover:border-violet-400 rounded-xl p-4 no-underline flex flex-col gap-1 transition-all">
            <span class="text-violet-300 font-extrabold">BEMYAGENT.md &rarr;</span>
            <span class="text-slate-400 text-[11px]">Contratto etico e RBAC Sentinelle</span>
          </NuxtLink>
          <NuxtLink to="/docs/ecosystem" class="bg-[#020420] border border-amber-500/35 hover:border-amber-400 rounded-xl p-4 no-underline flex flex-col gap-1 transition-all">
            <span class="text-amber-300 font-extrabold">Ecosystem &amp; Vision 3.0 &rarr;</span>
            <span class="text-slate-400 text-[11px]">Architettura Pure SQL &amp; Ruflo</span>
          </NuxtLink>
        </div>
      </section>
    </div>

    <DkpAdsWidget
      placement="feedInline"
      layout="horizontal"
      :limit="3"
      :show-advertise-link="true"
    />
  </DkpLayout>
</template>
