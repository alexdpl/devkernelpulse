<script setup lang="ts">
import { ref, computed } from 'vue'
import DkpHomeTelemetry from '~/components/DkpHomeTelemetry.vue'
import DkpAdsWidget from '~/components/ads/DkpAdsWidget.vue'

interface HealthPayload {
  status: string
  service?: string
  version?: string
  region?: string
  database?: string
  dbLatencyMs?: number | null
  measuredAt?: string
  timestamp?: string
}

interface HealthSnapshot {
  ok: boolean
  httpStatus: number
  gatewayRoundTripMs: number | null
  payload: HealthPayload | null
  errorMessage: string | null
  checkedAtIso: string
}

async function fetchHealthSnapshot(): Promise<HealthSnapshot> {
  const t0 = performance.now()
  try {
    const payload = await $fetch<HealthPayload>('/api/public/health', {
      cache: 'no-store'
    })
    const rt = Math.max(0, Math.round(performance.now() - t0))
    const isHealthy = payload?.status === 'HEALTHY' && payload?.database === 'CONNECTED'
    return {
      ok: isHealthy,
      httpStatus: 200,
      gatewayRoundTripMs: rt,
      payload,
      errorMessage: isHealthy ? null : 'Endpoint raggiungibile ma database non connesso.',
      checkedAtIso: payload?.measuredAt || payload?.timestamp || new Date().toISOString()
    }
  } catch (err: any) {
    const rt = Math.max(0, Math.round(performance.now() - t0))
    const body = err?.data && typeof err.data === 'object' ? (err.data as HealthPayload) : null
    const httpStatus = Number(err?.statusCode || err?.response?.status || 503)
    return {
      ok: false,
      httpStatus,
      gatewayRoundTripMs: rt,
      payload: body,
      errorMessage: body?.database === 'DISCONNECTED'
        ? 'Database Neon non raggiungibile al momento del controllo (HTTP 503).'
        : 'Impossibile completare il controllo /api/public/health.',
      checkedAtIso: body?.measuredAt || body?.timestamp || new Date().toISOString()
    }
  }
}

const { data: healthData } = await useAsyncData<HealthSnapshot>(
  'dkp-public-health',
  fetchHealthSnapshot
)

const isRefreshing = ref(false)

async function refreshStatus() {
  if (isRefreshing.value) return
  isRefreshing.value = true
  try {
    healthData.value = await fetchHealthSnapshot()
  } finally {
    isRefreshing.value = false
  }
}

function formatUtcTimestamp(iso?: string | null): string {
  if (!iso) return 'N/D'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return 'N/D'
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())} UTC`
}

const isHealthy = computed(() => Boolean(healthData.value?.ok))
const dbStatus = computed(() => healthData.value?.payload?.database || 'DISCONNECTED')
const dbLatencyLabel = computed(() => {
  const val = healthData.value?.payload?.dbLatencyMs
  return typeof val === 'number' && Number.isFinite(val) ? `${val}ms` : 'N/D'
})
const gatewayLatencyLabel = computed(() => {
  const val = healthData.value?.gatewayRoundTripMs
  return typeof val === 'number' && Number.isFinite(val) ? `${val}ms` : 'N/D'
})
const regionLabel = computed(() => healthData.value?.payload?.region || 'europe-west4')
const versionLabel = computed(() => healthData.value?.payload?.version || 'v2.8.0-PURE-SQL-NEXT')
const measuredAtLabel = computed(() => formatUtcTimestamp(healthData.value?.checkedAtIso))

const services = computed(() => [
  {
    name: 'DKP API Gateway (/api/public/health)',
    desc: 'Risposta HTTP e tempo round-trip del controllo pubblico (no-store)',
    state: healthData.value?.payload ? 'operational' : 'down',
    badge: healthData.value?.payload ? `HTTP ${healthData.value.httpStatus}` : 'Errore',
    latency: gatewayLatencyLabel.value,
    probe: 'Probe live'
  },
  {
    name: 'Neon PostgreSQL Serverless',
    desc: 'Query reale SELECT 1 eseguita dal backend Pure SQL',
    state: dbStatus.value === 'CONNECTED' ? 'operational' : 'down',
    badge: dbStatus.value === 'CONNECTED' ? 'Connesso' : 'Disconnesso',
    latency: dbLatencyLabel.value,
    probe: 'Probe live'
  },
  {
    name: 'Pulse Sentinel Shield (middleware)',
    desc: 'Ispezione payload sui prefissi protetti; non espone sonda pubblica di latenza',
    state: 'unmonitored',
    badge: 'Non sondato qui',
    latency: 'N/D',
    probe: 'Senza sonda'
  },
  {
    name: 'Proof of Code Vault Engine',
    desc: 'Notarizzazione SHA-256 on-demand; nessuna sonda pubblica automatica',
    state: 'unmonitored',
    badge: 'Non sondato qui',
    latency: 'N/D',
    probe: 'Senza sonda'
  },
  {
    name: 'Pulse Nexus Protocol (AI Chat)',
    desc: 'Dipende da provider LLM esterni; verificato solo su richiesta autenticata',
    state: 'unmonitored',
    badge: 'Non sondato qui',
    latency: 'N/D',
    probe: 'Senza sonda'
  }
])

useDkpSeo({
  title: 'Stato del Sistema - DevKernelPulse',
  description: 'Controllo live dello stato di /api/public/health e della query SELECT 1 su Neon PostgreSQL con timestamp UTC misurato.',
  type: 'website',
  canonicalPath: '/status'
})
</script>

<template>
  <DkpHomeTelemetry />
  <DkpLayout
    title="Stato del Sistema"
    subtitle="Controllo live di API Gateway e database Neon Pure SQL con timestamp UTC"
    :show-sidebar-ads="true"
  >
    <div class="relative min-h-screen bg-[#020412] text-slate-300 font-sans p-6 sm:p-10 overflow-hidden">
      <div
        class="absolute inset-0 pointer-events-none opacity-40"
        style="background-image: linear-gradient(rgba(30, 41, 59, 0.4) 1px, transparent 1px), linear-gradient(90deg, rgba(30, 41, 59, 0.4) 1px, transparent 1px); background-size: 40px 40px;"
      ></div>

      <div class="relative z-10 max-w-6xl mx-auto flex flex-col gap-8">
        <!-- HERO & BANNER STATO REALE -->
        <header class="flex flex-col gap-4">
          <div class="flex items-center gap-3 text-sky-400 font-bold text-xs sm:text-sm tracking-wider uppercase font-mono">
            <span class="bg-gradient-to-r from-amber-500 to-yellow-600 text-[#020412] px-2.5 py-0.5 rounded shadow-[0_0_10px_rgba(234,179,8,0.3)]">{{ versionLabel }}</span>
            System Health / Health Check Reale
          </div>
          <h2 class="text-3xl sm:text-5xl font-black text-white tracking-tight flex items-center gap-3 font-sans">
            API Status &amp; Latency
          </h2>
          <p class="text-slate-400 text-lg font-sans">
            Dati rilevati in tempo reale da <code class="text-sky-300 font-mono text-base">/api/public/health</code> senza simulazioni. I moduli privi di sonda pubblica sono indicati esplicitamente.
          </p>

          <div
            :class="[
              'mt-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-[#090d16]/80 backdrop-blur-md border-l-4 border-y border-r border-slate-800 p-6 rounded-xl shadow-2xl',
              isHealthy ? 'border-l-[#00dc82]' : 'border-l-rose-500'
            ]"
          >
            <div class="flex items-center gap-4">
              <div class="relative flex h-4 w-4 shrink-0">
                <span
                  :class="[
                    'animate-ping absolute inline-flex h-full w-full rounded-full opacity-75',
                    isHealthy ? 'bg-emerald-400' : 'bg-rose-400'
                  ]"
                ></span>
                <span
                  :class="[
                    'relative inline-flex rounded-full h-4 w-4',
                    isHealthy ? 'bg-emerald-500' : 'bg-rose-500'
                  ]"
                ></span>
              </div>
              <div>
                <div class="text-white font-extrabold text-xl tracking-wide font-sans">
                  {{ isHealthy ? 'Gateway e Database Operativi' : 'Servizio Degradato' }}
                </div>
                <div v-if="healthData?.errorMessage" class="text-rose-300 text-xs font-mono mt-1">
                  {{ healthData.errorMessage }}
                </div>
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-3 font-mono text-xs">
              <span class="text-slate-400">
                Misurato: <strong class="text-slate-100">{{ measuredAtLabel }}</strong>
              </span>
              <button
                type="button"
                :disabled="isRefreshing"
                @click="refreshStatus"
                class="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-cyan-300 font-bold cursor-pointer disabled:opacity-50"
              >
                {{ isRefreshing ? 'Verifica...' : 'Aggiorna misura' }}
              </button>
            </div>
          </div>
        </header>

        <!-- METRICHE MISURATE -->
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          <div class="bg-[#090d16]/80 backdrop-blur-md border border-slate-800 p-6 rounded-xl shadow-xl flex flex-col">
            <span class="text-xs text-slate-400 font-bold uppercase tracking-widest mb-2 font-mono">API Gateway RTT</span>
            <span class="text-4xl font-black text-emerald-400 font-mono">{{ gatewayLatencyLabel }}</span>
            <span class="text-sm text-slate-500 font-medium mt-auto font-sans">Region {{ regionLabel }}</span>
          </div>

          <div class="bg-[#090d16]/80 backdrop-blur-md border border-slate-800 p-6 rounded-xl shadow-xl flex flex-col">
            <span class="text-xs text-slate-400 font-bold uppercase tracking-widest mb-2 font-mono">Neon PostgreSQL</span>
            <span :class="['text-4xl font-black font-mono', dbStatus === 'CONNECTED' ? 'text-sky-400' : 'text-rose-400']">
              {{ dbLatencyLabel }}
            </span>
            <span class="text-sm text-slate-500 font-medium mt-auto font-sans">SELECT 1 ({{ dbStatus }})</span>
          </div>

          <div class="bg-[#090d16]/80 backdrop-blur-md border border-slate-800 p-6 rounded-xl shadow-xl flex flex-col">
            <span class="text-xs text-slate-400 font-bold uppercase tracking-widest mb-2 font-mono">Esito Health Check</span>
            <span :class="['text-3xl font-black mt-1 font-mono', isHealthy ? 'text-emerald-400' : 'text-rose-400']">
              {{ healthData?.payload?.status || 'ERROR' }}
            </span>
            <span class="text-sm text-slate-500 font-medium mt-auto font-sans">HTTP {{ healthData?.httpStatus || 503 }} (no-store)</span>
          </div>

          <div class="bg-[#090d16]/80 backdrop-blur-md border border-slate-800 p-6 rounded-xl shadow-xl flex flex-col">
            <span class="text-xs text-slate-400 font-bold uppercase tracking-widest mb-2 font-mono">Ultimo Rilevamento</span>
            <span class="text-base font-black text-amber-300 mt-1 font-mono leading-snug">
              {{ measuredAtLabel }}
            </span>
            <span class="text-sm text-slate-500 font-medium mt-auto font-sans">Orario server/client UTC</span>
          </div>
        </div>

        <!-- TABELLA COMPONENTI -->
        <section class="bg-[#090d16]/80 backdrop-blur-md border border-slate-800 rounded-xl p-6 sm:p-8 shadow-xl">
          <div class="flex flex-wrap justify-between items-center gap-3 border-b border-slate-800 pb-4 mb-6">
            <h3 class="text-xl font-extrabold text-white font-sans m-0">Stato dei Componenti</h3>
            <span class="bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 text-[10px] font-black px-2.5 py-1 rounded tracking-wider font-mono">
              2 SONDE LIVE &bull; 3 NON SONDATE QUI
            </span>
          </div>

          <div class="flex flex-col gap-3 font-mono">
            <div
              v-for="s in services"
              :key="s.name"
              class="flex flex-col sm:flex-row justify-between items-start sm:items-center bg-[#020412]/50 border border-slate-800 p-4 rounded-lg"
            >
              <div class="flex items-center gap-4 mb-3 sm:mb-0">
                <div
                  :class="[
                    'w-2.5 h-2.5 rounded-full shrink-0',
                    s.state === 'operational'
                      ? 'bg-emerald-400 shadow-[0_0_8px_rgba(0,220,130,0.6)]'
                      : s.state === 'down'
                        ? 'bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.6)]'
                        : 'bg-slate-500'
                  ]"
                ></div>
                <div>
                  <div class="text-slate-100 font-bold font-sans">{{ s.name }}</div>
                  <div class="text-slate-500 text-xs mt-0.5 font-sans">{{ s.desc }}</div>
                </div>
              </div>

              <div class="flex items-center gap-4 sm:gap-6 w-full sm:w-auto justify-between sm:justify-end text-xs">
                <span :class="['font-bold w-16 text-right', s.latency === 'N/D' ? 'text-slate-500' : 'text-sky-400']">
                  {{ s.latency }}
                </span>
                <span class="text-slate-400">{{ s.probe }}</span>
                <span
                  :class="[
                    'text-[10px] font-black px-2.5 py-1 rounded uppercase tracking-wider border',
                    s.state === 'operational'
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                      : s.state === 'down'
                        ? 'bg-rose-500/10 border-rose-500/30 text-rose-400'
                        : 'bg-slate-800 border-slate-700 text-slate-400'
                  ]"
                >
                  {{ s.badge }}
                </span>
              </div>
            </div>
          </div>
        </section>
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