<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import DkpAdminShell from '~/components/admin/DkpAdminShell.vue'

definePageMeta({
  middleware: 'admin-only'
})

const selectedRange = ref<'24h' | '7d' | '30d' | 'all'>('7d')
const data = ref<any>(null)
const isLoading = ref(true)
const errorMsg = ref<string | null>(null)
const lastUpdated = ref('')

const ranges: Array<{ key: '24h' | '7d' | '30d' | 'all'; label: string }> = [
  { key: '24h', label: '24 ore' },
  { key: '7d', label: '7 giorni' },
  { key: '30d', label: '30 giorni' },
  { key: 'all', label: 'Tutto' }
]

async function fetchMetrics(range = selectedRange.value) {
  isLoading.value = true
  errorMsg.value = null
  try {
    const res: any = await $dkpAdmin(`/api/admin/metrics-funnel?range=${range}&_t=${Date.now()}`)
    if (res?.success) {
      data.value = res
      lastUpdated.value = new Date().toLocaleTimeString('it-IT')
    } else {
      errorMsg.value = 'Risposta inattesa dal server metriche.'
    }
  } catch (err: any) {
    errorMsg.value = err?.data?.statusMessage || 'Impossibile caricare le metriche reali in questo momento.'
  } finally {
    isLoading.value = false
  }
}

function setRange(r: '24h' | '7d' | '30d' | 'all') {
  if (selectedRange.value === r && data.value) return
  selectedRange.value = r
  void fetchMetrics(r)
}

function fmt(val: unknown): string {
  if (val === null || val === undefined || val === '') return '\u2014'
  const num = Number(val)
  return Number.isFinite(num) ? num.toLocaleString('it-IT') : String(val)
}

function fmtSources(obj: Record<string, number> | null | undefined): string {
  if (!obj || typeof obj !== 'object') return '\u2014'
  const entries = Object.entries(obj).filter(([, v]) => Number(v) > 0).sort((a, b) => Number(b[1]) - Number(a[1]))
  if (!entries.length) return '\u2014'
  return entries.map(([k, v]) => `${k}: ${v}`).join(' \u2022 ')
}

const funnel = computed(() => data.value?.funnel || {})
const avail = computed(() => data.value?.dataAvailability || {})
const regs = computed(() => funnel.value?.registrations || null)
const devKeys = computed(() => funnel.value?.apiKeys?.developerKeys || null)
const gwKeys = computed(() => funnel.value?.apiKeys?.gatewayKeys || null)
const apiCalls = computed(() => funnel.value?.apiCalls || null)
const community = computed(() => funnel.value?.community || {})
const revenue = computed(() => funnel.value?.revenue || {})
const dailyRegs = computed<Array<{ day: string; count: number }>>(() => funnel.value?.registrationsDaily14d || [])
const maxDailyReg = computed(() => Math.max(1, ...dailyRegs.value.map((d) => Number(d.count || 0))))

const activationRate = computed(() => {
  const total = Number(devKeys.value?.totalKeys || 0)
  const active = Number(devKeys.value?.activatedKeys || 0)
  if (!total) return '\u2014'
  return `${Math.round((active / total) * 100)}%`
})

onMounted(() => {
  void fetchMetrics(selectedRange.value)
})
</script>

<template>
  <DkpAdminShell
    title="Funnel & Metriche Reali"
    subtitle="Visite umani vs crawler, attribuzione canali, attivazione chiavi API, community/XP e ricavi reali. Solo metadati verificati su Neon PostgreSQL."
    badge="METRICS ENGINE &bull; ZERO FAKE DATA"
    seo-title="Metriche &amp; Funnel &mdash; DKP Admin v2.8"
  >
    <template #actions>
      <div class="flex flex-wrap items-center gap-2">
        <div class="inline-flex rounded-xl border border-slate-800 bg-[#050914] p-1 gap-1">
          <button
            v-for="r in ranges"
            :key="r.key"
            type="button"
            class="px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition-colors border-none cursor-pointer"
            :class="selectedRange === r.key ? 'bg-emerald-500 text-slate-950' : 'bg-transparent text-slate-300 hover:text-white'"
            @click="setRange(r.key)"
          >
            {{ r.label }}
          </button>
        </div>
        <button
          type="button"
          class="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-mono font-bold text-cyan-300 cursor-pointer"
          :disabled="isLoading"
          @click="fetchMetrics(selectedRange)"
        >
          {{ isLoading ? 'Carico...' : 'Aggiorna' }}
        </button>
        <NuxtLink
          to="/admin/telemetry"
          class="px-3.5 py-2 rounded-xl bg-[#050914] border border-slate-800 hover:border-emerald-500/40 text-xs font-mono text-slate-300 no-underline"
        >
          Live Telemetry &rarr;
        </NuxtLink>
      </div>
    </template>

    <div class="space-y-6 font-sans">
      <div v-if="errorMsg" class="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200 font-mono">
        {{ errorMsg }}
      </div>

      <div class="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-slate-400">
        <span>Finestra attiva: <strong class="text-white">{{ selectedRange.toUpperCase() }}</strong></span>
        <span>
          DB query: <strong class="text-emerald-400">{{ data?.dbLatencyMs !== undefined ? `${data.dbLatencyMs} ms` : '\u2014' }}</strong>
          <span v-if="lastUpdated"> &bull; Aggiornato: {{ lastUpdated }}</span>
        </span>
      </div>

      <!-- Note trasparenza e warning reali -->
      <div
        v-if="(data?.notes?.length || 0) > 0 || (data?.warnings?.length || 0) > 0"
        class="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4 space-y-2 text-xs text-amber-200"
      >
        <div class="font-mono font-bold uppercase tracking-wider text-amber-300">Stato Copertura Dati</div>
        <ul class="m-0 pl-4 space-y-1">
          <li v-for="(n, idx) in (data?.notes || [])" :key="'n-' + idx">{{ n }}</li>
          <li v-for="(w, idx) in (data?.warnings || [])" :key="'w-' + idx" class="text-rose-300">Query warning: {{ w }}</li>
        </ul>
      </div>

      <!-- KPI PRINCIPALI DEL FUNNEL -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div class="rounded-2xl border border-slate-800 bg-[#050914] p-4 space-y-1.5">
          <div class="text-[11px] font-mono uppercase text-slate-400">Visite Umane (tracker)</div>
          <div class="text-2xl font-black text-emerald-400 font-mono">{{ fmt(funnel.visitsHuman) }}</div>
          <div class="text-[11px] text-slate-400">
            {{ avail.humanVsCrawlerVisits ? `Ignoti: ${fmt(funnel.visitsUnknown)}` : 'In attesa di primo evento' }}
          </div>
        </div>

        <div class="rounded-2xl border border-slate-800 bg-[#050914] p-4 space-y-1.5">
          <div class="text-[11px] font-mono uppercase text-slate-400">Visite Crawler / Bot</div>
          <div class="text-2xl font-black text-cyan-400 font-mono">{{ fmt(funnel.visitsCrawler) }}</div>
          <div class="text-[11px] text-slate-400">
            {{ avail.humanVsCrawlerVisits ? `Click /go/: ${fmt(funnel.shortlinkClicksInRange)}` : 'In attesa di primo evento' }}
          </div>
        </div>

        <div class="rounded-2xl border border-slate-800 bg-[#050914] p-4 space-y-1.5">
          <div class="text-[11px] font-mono uppercase text-slate-400">Registrazioni (nel range)</div>
          <div class="text-2xl font-black text-white font-mono">{{ fmt(regs?.inRange) }}</div>
          <div class="text-[11px] text-slate-400">
            Totale: {{ fmt(regs?.totalAllTime) }} &bull; 24h: {{ fmt(regs?.last24h) }} &bull; 7g: {{ fmt(regs?.last7d) }}
          </div>
        </div>

        <div class="rounded-2xl border border-slate-800 bg-[#050914] p-4 space-y-1.5">
          <div class="text-[11px] font-mono uppercase text-slate-400">Chiavi API Attivate</div>
          <div class="text-2xl font-black text-amber-300 font-mono">{{ fmt(devKeys?.activatedKeys) }} / {{ fmt(devKeys?.totalKeys) }}</div>
          <div class="text-[11px] text-slate-400">
            Attivazione: {{ activationRate }} &bull; Nel range: {{ fmt(devKeys?.createdInRange) }}
          </div>
        </div>
      </div>

      <!-- CHIAMATE API & TREND REGISTRAZIONI -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div class="rounded-2xl border border-slate-800 bg-[#050914] p-5 space-y-4">
          <div class="flex items-center justify-between">
            <h2 class="text-sm font-mono font-bold uppercase text-cyan-300 m-0">Attivazione &amp; Traffico API</h2>
            <span class="text-[11px] font-mono text-slate-400">api_logs</span>
          </div>
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            <div class="rounded-xl border border-slate-800/80 bg-[#020617] p-3">
              <div class="text-[10px] font-mono text-slate-400 uppercase">Chiamate</div>
              <div class="text-lg font-black text-white font-mono mt-1">{{ fmt(apiCalls?.totalCalls) }}</div>
            </div>
            <div class="rounded-xl border border-slate-800/80 bg-[#020617] p-3">
              <div class="text-[10px] font-mono text-slate-400 uppercase">Chiavi attive</div>
              <div class="text-lg font-black text-emerald-400 font-mono mt-1">{{ fmt(apiCalls?.activeKeysCalling) }}</div>
            </div>
            <div class="rounded-xl border border-slate-800/80 bg-[#020617] p-3">
              <div class="text-[10px] font-mono text-slate-400 uppercase">Errori 4xx/5xx</div>
              <div class="text-lg font-black text-rose-400 font-mono mt-1">{{ fmt(apiCalls?.errorCalls) }}</div>
            </div>
            <div class="rounded-xl border border-slate-800/80 bg-[#020617] p-3">
              <div class="text-[10px] font-mono text-slate-400 uppercase">Latenza avg / p95</div>
              <div class="text-sm font-black text-cyan-300 font-mono mt-2">
                {{ apiCalls?.avgLatencyMs !== null && apiCalls?.avgLatencyMs !== undefined ? `${apiCalls.avgLatencyMs}` : '\u2014' }}
                /
                {{ apiCalls?.p95LatencyMs !== null && apiCalls?.p95LatencyMs !== undefined ? `${apiCalls.p95LatencyMs}` : '\u2014' }} ms
              </div>
            </div>
          </div>

          <div v-if="gwKeys" class="text-[11px] font-mono text-slate-400 border-t border-slate-800 pt-3">
            Gateway <strong class="text-slate-200">dkp_api_keys</strong> esterne:
            {{ fmt(gwKeys.externalActivated) }} attivate / {{ fmt(gwKeys.externalTotal) }} totali
            <span class="text-amber-300"> ({{ fmt(gwKeys.systemSeedsExcluded) }} chiavi seed interne escluse)</span>
          </div>

          <div v-if="(funnel.apiKeys?.developerKeysByTier || []).length" class="flex flex-wrap gap-2">
            <span
              v-for="t in funnel.apiKeys.developerKeysByTier"
              :key="t.tier"
              class="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-[11px] font-mono text-slate-300"
            >
              {{ t.tier }}: <strong class="text-white">{{ fmt(t.activatedCount) }}/{{ fmt(t.keysCount) }}</strong>
            </span>
          </div>
        </div>

        <div class="rounded-2xl border border-slate-800 bg-[#050914] p-5 space-y-4">
          <div class="flex items-center justify-between">
            <h2 class="text-sm font-mono font-bold uppercase text-emerald-300 m-0">Registrazioni giornaliere (14g)</h2>
            <span class="text-[11px] font-mono text-slate-400">users</span>
          </div>
          <div v-if="dailyRegs.length" class="flex items-end gap-1.5 h-32 pt-4">
            <div
              v-for="d in dailyRegs"
              :key="d.day"
              class="flex-1 flex flex-col items-center gap-1 min-w-0"
              :title="`${d.day}: ${d.count}`"
            >
              <span class="text-[9px] font-mono text-slate-300">{{ d.count }}</span>
              <div
                class="w-full rounded-t bg-emerald-500/75 min-h-[4px]"
                :style="{ height: `${Math.max(4, Math.round((Number(d.count || 0) / maxDailyReg) * 88))}px` }"
              ></div>
              <span class="text-[9px] font-mono text-slate-500 truncate w-full text-center">{{ d.day.slice(5) }}</span>
            </div>
          </div>
          <div v-else class="text-xs font-mono text-slate-500 py-10 text-center">
            Nessuna registrazione negli ultimi 14 giorni.
          </div>
        </div>
      </div>

      <!-- COMMUNITY / XP & RICAVI REALI -->
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div class="lg:col-span-2 rounded-2xl border border-slate-800 bg-[#050914] p-5 space-y-3">
          <h2 class="text-sm font-mono font-bold uppercase text-violet-300 m-0">Community, Contenuti &amp; XP</h2>
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
            <div class="rounded-xl border border-slate-800 bg-[#020617] p-3">
              <div class="text-slate-400 text-[10px] uppercase">Blog pubblicati</div>
              <div class="text-white text-base font-black mt-1">{{ fmt(community.blogPostsPublished?.inRange) }}</div>
              <div class="text-slate-500 text-[10px]">Tot: {{ fmt(community.blogPostsPublished?.total) }}</div>
            </div>
            <div class="rounded-xl border border-slate-800 bg-[#020617] p-3">
              <div class="text-slate-400 text-[10px] uppercase">Thread Nodi</div>
              <div class="text-white text-base font-black mt-1">{{ fmt(community.nodePosts?.inRange) }}</div>
              <div class="text-slate-500 text-[10px]">Tot: {{ fmt(community.nodePosts?.total) }}</div>
            </div>
            <div class="rounded-xl border border-slate-800 bg-[#020617] p-3">
              <div class="text-slate-400 text-[10px] uppercase">Commenti</div>
              <div class="text-white text-base font-black mt-1">{{ fmt(community.nodeComments?.inRange) }}</div>
              <div class="text-slate-500 text-[10px]">Tot: {{ fmt(community.nodeComments?.total) }}</div>
            </div>
            <div class="rounded-xl border border-slate-800 bg-[#020617] p-3">
              <div class="text-slate-400 text-[10px] uppercase">Segnali / News</div>
              <div class="text-white text-base font-black mt-1">{{ fmt(community.newsStories?.inRange) }}</div>
              <div class="text-slate-500 text-[10px]">Tot: {{ fmt(community.newsStories?.total) }}</div>
            </div>
            <div class="rounded-xl border border-slate-800 bg-[#020617] p-3">
              <div class="text-slate-400 text-[10px] uppercase">Audit Ledger</div>
              <div class="text-white text-base font-black mt-1">{{ fmt(community.vaultEntries?.inRange) }}</div>
              <div class="text-slate-500 text-[10px]">Tot: {{ fmt(community.vaultEntries?.total) }}</div>
            </div>
            <div class="rounded-xl border border-slate-800 bg-[#020617] p-3">
              <div class="text-slate-400 text-[10px] uppercase">XP erogati</div>
              <div class="text-emerald-400 text-base font-black mt-1">{{ fmt(community.xp?.xpGranted) }}</div>
              <div class="text-slate-500 text-[10px]">Utenti attivi: {{ fmt(community.xp?.activeUsers) }}</div>
            </div>
            <div class="rounded-xl border border-slate-800 bg-[#020617] p-3">
              <div class="text-slate-400 text-[10px] uppercase">XP spesi</div>
              <div class="text-amber-300 text-base font-black mt-1">{{ fmt(community.xp?.xpSpent) }}</div>
              <div class="text-slate-500 text-[10px]">Tx: {{ fmt(community.xp?.txCount) }}</div>
            </div>
            <div class="rounded-xl border border-slate-800 bg-[#020617] p-3">
              <div class="text-slate-400 text-[10px] uppercase">Bounties / Ads</div>
              <div class="text-white text-base font-black mt-1">{{ fmt(community.bounties?.total) }} / {{ fmt(community.adsCampaigns?.total) }}</div>
              <div class="text-slate-500 text-[10px]">Totali in DB</div>
            </div>
          </div>
        </div>

        <div class="rounded-2xl border border-slate-800 bg-[#050914] p-5 space-y-3">
          <h2 class="text-sm font-mono font-bold uppercase text-amber-300 m-0">Ricavi Reali (orders)</h2>
          <div v-if="(revenue.paidByCurrency || []).length" class="space-y-2">
            <div
              v-for="row in revenue.paidByCurrency"
              :key="row.currency"
              class="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 flex items-center justify-between font-mono"
            >
              <div>
                <div class="text-xs text-emerald-300 font-bold">{{ row.currency }}</div>
                <div class="text-[11px] text-slate-400">{{ fmt(row.paidOrders) }} ordini pagati</div>
              </div>
              <div class="text-xl font-black text-white">{{ row.grossAmount }}</div>
            </div>
          </div>
          <div v-else class="text-xs font-mono text-slate-400 py-4">
            Nessun ordine pagato nella finestra selezionata.
          </div>
          <div v-if="(revenue.ordersByStatus || []).length" class="border-t border-slate-800 pt-3 flex flex-wrap gap-2">
            <span
              v-for="s in revenue.ordersByStatus"
              :key="s.status"
              class="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-[11px] font-mono text-slate-300"
            >
              {{ s.status }}: <strong class="text-white">{{ fmt(s.count) }}</strong>
            </span>
          </div>
        </div>
      </div>

      <!-- CANALI TRACKER & TOP PATH UMANI VS CRAWLER -->
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div class="rounded-2xl border border-slate-800 bg-[#050914] p-5 space-y-3">
          <h2 class="text-sm font-mono font-bold uppercase text-cyan-300 m-0">Canali nel range (tracker)</h2>
          <div class="flex flex-wrap gap-2 text-[10px] font-mono text-slate-400">
            <span>Signup tracciati: <strong class="text-white">{{ fmt(funnel.signupsTracked) }}</strong></span>
            <span>&bull;</span>
            <span>Key create: <strong class="text-amber-300">{{ fmt(funnel.apiKeysTracked) }}</strong></span>
            <span>&bull;</span>
            <span>1&ordf; chiamata: <strong class="text-emerald-400">{{ fmt(funnel.apiFirstCallsTracked) }}</strong></span>
          </div>
          <div v-if="(funnel.trafficByChannel || []).length" class="overflow-x-auto">
            <table class="w-full text-xs font-mono text-left border-collapse">
              <thead>
                <tr class="text-slate-400 border-b border-slate-800">
                  <th class="py-2 pr-2">Canale</th>
                  <th class="py-2 pr-2 text-right">Umani</th>
                  <th class="py-2 pr-2 text-right">Bot</th>
                  <th class="py-2 pr-2 text-right">/go/</th>
                  <th class="py-2 pr-2 text-right">Reg</th>
                  <th class="py-2 text-right">Key</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="c in funnel.trafficByChannel" :key="c.channel" class="border-b border-slate-800/50">
                  <td class="py-2 pr-2 text-white">{{ c.channel }}</td>
                  <td class="py-2 pr-2 text-right text-emerald-400">{{ fmt(c.human) }}</td>
                  <td class="py-2 pr-2 text-right text-cyan-300">{{ fmt(c.crawler) }}</td>
                  <td class="py-2 pr-2 text-right text-amber-300">{{ fmt(c.shortlinkClicks) }}</td>
                  <td class="py-2 pr-2 text-right text-white">{{ fmt(c.signups) }}</td>
                  <td class="py-2 text-right text-emerald-300">{{ fmt(c.apiKeys) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div v-else class="text-xs font-mono text-slate-500 py-6">In attesa di eventi in dkp_funnel_events.</div>
        </div>

        <div class="rounded-2xl border border-slate-800 bg-[#050914] p-5 space-y-3">
          <h2 class="text-sm font-mono font-bold uppercase text-emerald-300 m-0">Top pagine Umani</h2>
          <ul v-if="(funnel.topPathsHuman || []).length" class="m-0 p-0 list-none space-y-1.5 text-xs font-mono">
            <li v-for="p in funnel.topPathsHuman" :key="p.path" class="flex items-center justify-between gap-2 border-b border-slate-800/40 pb-1">
              <span class="text-slate-200 truncate">{{ p.path }}</span>
              <span class="text-emerald-400 font-bold shrink-0">{{ fmt(p.hits) }}</span>
            </li>
          </ul>
          <div v-else class="text-xs font-mono text-slate-500 py-6">Nessun dato ancora.</div>
        </div>

        <div class="rounded-2xl border border-slate-800 bg-[#050914] p-5 space-y-3">
          <h2 class="text-sm font-mono font-bold uppercase text-cyan-300 m-0">Top pagine Crawler</h2>
          <ul v-if="(funnel.topPathsCrawler || []).length" class="m-0 p-0 list-none space-y-1.5 text-xs font-mono">
            <li v-for="p in funnel.topPathsCrawler" :key="p.path" class="flex items-center justify-between gap-2 border-b border-slate-800/40 pb-1">
              <span class="text-slate-200 truncate">{{ p.path }}</span>
              <span class="text-cyan-300 font-bold shrink-0">{{ fmt(p.hits) }}</span>
            </li>
          </ul>
          <div v-else class="text-xs font-mono text-slate-500 py-6">Nessun dato ancora.</div>
        </div>
      </div>

      <!-- SHORTLINK CUMULATIVI & TOP ENDPOINT API -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div class="rounded-2xl border border-slate-800 bg-[#050914] p-5 space-y-3">
          <div class="flex items-center justify-between">
            <h2 class="text-sm font-mono font-bold uppercase text-amber-300 m-0">Shortlink (cumulativi)</h2>
            <NuxtLink to="/admin/shortlinks" class="text-[11px] font-mono text-cyan-300 no-underline">Gestisci &rarr;</NuxtLink>
          </div>
          <div v-if="(data?.channelsCumulative || []).length" class="overflow-x-auto">
            <table class="w-full text-xs font-mono text-left border-collapse">
              <thead>
                <tr class="text-slate-400 border-b border-slate-800">
                  <th class="py-2 pr-2">Slug</th>
                  <th class="py-2 pr-2 text-right">Click</th>
                  <th class="py-2">Sorgenti (?s=)</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="ch in data.channelsCumulative" :key="ch.slug" class="border-b border-slate-800/50">
                  <td class="py-2 pr-2 text-white">/go/{{ ch.slug }}</td>
                  <td class="py-2 pr-2 text-right text-amber-300 font-bold">{{ fmt(ch.clicksCount) }}</td>
                  <td class="py-2 text-slate-300 text-[11px]">{{ fmtSources(ch.sourceClicks) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div v-else class="text-xs font-mono text-slate-500 py-4">Nessuno shortlink salvato in dkp_short_links.</div>
        </div>

        <div class="rounded-2xl border border-slate-800 bg-[#050914] p-5 space-y-3">
          <div class="flex items-center justify-between">
            <h2 class="text-sm font-mono font-bold uppercase text-slate-200 m-0">Top Endpoint API</h2>
            <span class="text-[11px] font-mono text-slate-400">api_logs</span>
          </div>
          <div v-if="(funnel.apiTopEndpoints || []).length" class="overflow-x-auto">
            <table class="w-full text-xs font-mono text-left border-collapse">
              <thead>
                <tr class="text-slate-400 border-b border-slate-800">
                  <th class="py-2 pr-2">Endpoint</th>
                  <th class="py-2 pr-2 text-right">Calls</th>
                  <th class="py-2 pr-2 text-right">Err</th>
                  <th class="py-2 text-right">Avg</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="ep in funnel.apiTopEndpoints" :key="ep.endpoint" class="border-b border-slate-800/50">
                  <td class="py-2 pr-2 text-slate-200 truncate max-w-[220px]">{{ ep.endpoint }}</td>
                  <td class="py-2 pr-2 text-right text-white">{{ fmt(ep.calls) }}</td>
                  <td class="py-2 pr-2 text-right" :class="ep.errors > 0 ? 'text-rose-400' : 'text-slate-500'">{{ fmt(ep.errors) }}</td>
                  <td class="py-2 text-right text-cyan-300">{{ ep.avgLatencyMs !== null ? `${ep.avgLatencyMs}ms` : '\u2014' }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div v-else class="text-xs font-mono text-slate-500 py-4">Nessuna chiamata registrata in api_logs nella finestra attiva.</div>
        </div>
      </div>
    </div>
  </DkpAdminShell>
</template>
