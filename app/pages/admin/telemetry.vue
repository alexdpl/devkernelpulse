<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import DkpAdminShell from '~/components/admin/DkpAdminShell.vue'

definePageMeta({
  middleware: 'admin-only'
})

const telemetry = ref<any>(null)
const isLoading = ref(true)
const autoRefresh = ref(true)
const lastUpdated = ref('')
let pollTimer: any = null

async function fetchTelemetry() {
  try {
    const res: any = await $dkpAdmin(`/api/admin/telemetry?_t=${Date.now()}`)
    if (res?.success) {
      telemetry.value = res
      lastUpdated.value = new Date().toLocaleTimeString('it-IT')
    }
  } finally {
    isLoading.value = false
  }
}

const kpiCards = computed(() => {
  const k = telemetry.value?.kpi || {}
  return [
    { label: 'Utenti Registrati', value: k.usersCount ?? 0, tone: 'text-white' },
    { label: 'News Indicizzate', value: k.newsTotal ?? 0, tone: 'text-cyan-400' },
    { label: 'Tech Jobs', value: k.jobsTotal ?? 0, tone: 'text-amber-300' },
    { label: 'Ask DKP', value: k.askTotal ?? 0, tone: 'text-violet-300' },
    { label: 'Show DKP', value: k.showTotal ?? 0, tone: 'text-emerald-300' },
    { label: 'Articoli Blog', value: k.blogTotal ?? 0, tone: 'text-emerald-400' },
    { label: 'Thread Nodi', value: k.nodesTotal ?? 0, tone: 'text-violet-400' },
    { label: 'Commenti Nodi', value: k.commentsTotal ?? 0, tone: 'text-sky-400' },
    { label: 'Hash SHA-256 Vault', value: k.vaultTotal ?? 0, tone: 'text-emerald-300' },
    { label: 'Bounties Attivi', value: k.bountiesTotal ?? 0, tone: 'text-amber-400' },
    { label: 'Campagne Ads', value: k.adsTotal ?? 0, tone: 'text-cyan-300' },
    { label: 'Utenti Quarantena', value: k.quarantinedCount ?? 0, tone: 'text-rose-400' }
  ]
})

const onlineSessions = computed(() => telemetry.value?.onlineUsers || [])
const activeNodes = computed(() => telemetry.value?.nodesList || [])
const apiKeys = computed(() => telemetry.value?.apiKeysList || [])

onMounted(() => {
  void fetchTelemetry()
  pollTimer = setInterval(() => {
    if (autoRefresh.value) void fetchTelemetry()
  }, 15000)
})

onUnmounted(() => {
  if (pollTimer) clearInterval(pollTimer)
})
</script>

<template>
  <DkpAdminShell
    title="Live Telemetry & Real-Time Pulse"
    subtitle="Monitoraggio in tempo reale di sessioni attive, latenza NeonDB Pure SQL, metriche dei 10 Macro-Nodi e chiavi API."
    badge="LIVE TELEMETRY • KERNEL v2.7.0"
    seo-title="Live Telemetry — DKP Admin v2.7"
  >
    <template #actions>
      <span class="px-3 py-2 rounded-xl bg-[#050914] border border-slate-800 text-xs font-mono text-emerald-400 font-bold">
        DB Latency: {{ telemetry?.dbLatencyMs ?? '—' }} ms
      </span>
      <button
        type="button"
        @click="autoRefresh = !autoRefresh"
        :class="[
          'px-3.5 py-2 rounded-xl border text-xs font-mono font-bold cursor-pointer',
          autoRefresh ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300' : 'bg-slate-900 border-slate-700 text-slate-400'
        ]"
      >
        Auto-Refresh (15s): {{ autoRefresh ? 'ON' : 'OFF' }}
      </button>
      <button
        type="button"
        @click="fetchTelemetry"
        class="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-mono font-extrabold cursor-pointer"
      >
        Aggiorna Ora
      </button>
    </template>

    <!-- GRIGLIA KPI ECOSISTEMA -->
    <section class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 font-mono">
      <div
        v-for="item in kpiCards"
        :key="item.label"
        class="bg-dkp-card/95 border border-dkp-border rounded-2xl p-4 card-glow"
      >
        <div class="text-[10px] text-slate-400 uppercase tracking-wider">{{ item.label }}</div>
        <div :class="['text-2xl font-black mt-1', item.tone]">
          {{ isLoading && !telemetry ? '...' : item.value }}
        </div>
      </div>
    </section>

    <!-- SESSIONI ATTIVE IN TEMPO REALE -->
    <section class="bg-dkp-card/95 border border-dkp-border rounded-2xl p-5 card-glow space-y-4 font-mono text-xs">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <span class="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse"></span>
          <h2 class="text-base font-extrabold text-white m-0 font-display">
            Sessioni Live Attive ({{ onlineSessions.length }})
          </h2>
        </div>
        <span v-if="lastUpdated" class="text-[11px] text-slate-400">
          Ultimo rilevamento: {{ lastUpdated }} &bull; Tabella News: <strong class="text-cyan-300">{{ telemetry?.newsTable || 'news' }}</strong>
        </span>
      </div>

      <div v-if="onlineSessions.length === 0" class="text-center text-slate-400 py-6">
        Nessuna sessione attiva rilevata negli ultimi 5 minuti.
      </div>
      <div v-else class="overflow-x-auto">
        <table class="w-full text-left border-collapse">
          <thead>
            <tr class="bg-dkp-bg border-b border-dkp-border text-slate-400 uppercase text-[10px]">
              <th class="p-3">Utente / Stato</th>
              <th class="p-3">Percorso Attivo</th>
              <th class="p-3">IP Client</th>
              <th class="p-3">OS / Browser</th>
              <th class="p-3 text-right">Ultimo Ping</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-dkp-border/60">
            <tr v-for="s in onlineSessions" :key="s.sessionKey" class="hover:bg-slate-900/50">
              <td class="p-3 font-bold">
                <span v-if="s.isAuthenticated" class="text-emerald-400">@{{ s.username || 'auth_user' }}</span>
                <span v-else class="text-slate-400">Guest Visitor</span>
              </td>
              <td class="p-3 text-cyan-300">{{ s.path || '/' }}</td>
              <td class="p-3 text-slate-300">{{ s.ip || '—' }}</td>
              <td class="p-3 text-slate-400">{{ s.os || 'Unknown' }} &bull; {{ s.browser || 'Web' }} ({{ s.device || 'Desktop' }})</td>
              <td class="p-3 text-right text-amber-300">{{ s.ageSec }}s fa</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- MACRO-NODI E CHIAVI API -->
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6 font-mono text-xs">
      <section class="bg-dkp-card/95 border border-dkp-border rounded-2xl p-5 card-glow space-y-3">
        <h3 class="text-base font-extrabold text-white m-0 font-display">Macro-Nodi Attivi ({{ activeNodes.length }})</h3>
        <div class="divide-y divide-slate-800/80 max-h-72 overflow-y-auto">
          <div v-for="n in activeNodes" :key="n.id" class="py-2.5 flex items-center justify-between gap-2">
            <div>
              <div class="text-violet-300 font-bold">n/{{ n.slug }}</div>
              <div class="text-[11px] text-slate-400 font-sans">{{ n.name }}</div>
            </div>
            <NuxtLink :to="`/nodes/n/${n.slug}`" target="_blank" class="px-2.5 py-1 rounded bg-slate-900 border border-slate-700 text-cyan-300 no-underline text-[11px]">
              Apri ↗
            </NuxtLink>
          </div>
        </div>
      </section>

      <section class="bg-dkp-card/95 border border-dkp-border rounded-2xl p-5 card-glow space-y-3">
        <h3 class="text-base font-extrabold text-white m-0 font-display">Ultime Chiavi API Gateway ({{ apiKeys.length }})</h3>
        <div class="divide-y divide-slate-800/80 max-h-72 overflow-y-auto">
          <div v-for="k in apiKeys" :key="k.id" class="py-2.5 flex items-center justify-between gap-2">
            <div>
              <div class="text-white font-bold">{{ k.name }} <span class="text-cyan-400">({{ k.key_prefix }}...)</span></div>
              <div class="text-[11px] text-slate-400">Tier: {{ k.tier }}</div>
            </div>
            <span
              :class="[
                'px-2 py-0.5 rounded text-[10px] font-bold border',
                k.is_active ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40' : 'bg-rose-500/15 text-rose-300 border-rose-500/40'
              ]"
            >
              {{ k.is_active ? 'ACTIVE' : 'REVOKED' }}
            </span>
          </div>
        </div>
      </section>
    </div>
  </DkpAdminShell>
</template>
