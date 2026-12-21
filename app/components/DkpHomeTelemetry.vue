<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'

const isLoading = ref(true)
const telemetry = ref({
  dbStatus: 'CHECKING',
  latencyMs: null as number | null,
  httpRttMs: null as number | null,
  dbLatencyMs: null as number | null,
  sentinelMode: 'ACTIVE \u2022 SAST STRICT',
  armorStatus: 'PROTECTED \u2022 L7 WAF',
  vaultBlock: '',
  storiesCount: 0
})

const dbBadgeClass = computed(() => {
  const s = telemetry.value.dbStatus.toUpperCase()
  if (s === 'CONNECTED' || s === 'ONLINE' || s === 'HEALTHY') {
    return 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
  }
  if (s === 'CHECKING') {
    return 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
  }
  return 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
})

const pingDisplay = computed(() => {
  if (telemetry.value.latencyMs !== null) return `${telemetry.value.latencyMs}ms`
  return isLoading.value ? '...' : 'N/D'
})

const pingTitle = computed(() => {
  const parts: string[] = []
  if (telemetry.value.dbLatencyMs !== null) parts.push(`DB: ${telemetry.value.dbLatencyMs}ms`)
  if (telemetry.value.httpRttMs !== null) parts.push(`RTT HTTP: ${telemetry.value.httpRttMs}ms`)
  return parts.join(' \u2022 ') || 'Misurazione latenza reale'
})

onMounted(async () => {
  const t0 = performance.now()
  try {
    const res: any = await $fetch('/api/public/metrics', { cache: 'no-store' })
    const rtt = Math.max(0, Math.round(performance.now() - t0))
    telemetry.value.httpRttMs = rtt

    const rawLat = res?.database?.latencyMs ?? res?.latencyMs ?? res?.db?.latencyMs
    const parsedDbLat = rawLat !== null && rawLat !== undefined && rawLat !== '' ? Number(rawLat) : NaN
    if (Number.isFinite(parsedDbLat) && parsedDbLat >= 0) {
      const dbMs = Math.round(parsedDbLat)
      telemetry.value.dbLatencyMs = dbMs
      telemetry.value.latencyMs = dbMs
    } else if (res?.success) {
      telemetry.value.latencyMs = rtt
    }

    telemetry.value.dbStatus = String(
      res?.database?.badge || res?.dbStatus || (res?.success ? 'CONNECTED' : 'UNAVAILABLE')
    )
    if (res?.counts?.stories !== undefined) telemetry.value.storiesCount = Number(res.counts.stories || 0)
    if (res?.vaultBlock) telemetry.value.vaultBlock = String(res.vaultBlock)
  } catch {
    telemetry.value.dbStatus = 'UNAVAILABLE'
  } finally {
    isLoading.value = false
  }
})
</script>

<template>
  <section aria-label="DKP Live Infrastructure Telemetry" class="mb-6 font-mono">
    <div class="bg-[#050914]/95 border border-cyan-500/35 rounded-2xl p-4 shadow-[0_0_30px_rgba(6,182,212,0.08)]">
      <div class="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-800/90 text-[11px]">
        <div class="flex items-center gap-2">
          <span class="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shadow-[0_0_8px_#34d399]"></span>
          <span class="text-cyan-400 font-extrabold tracking-wider uppercase">DKP LIVE TELEMETRY &amp; EDGE DEFENSE GRID</span>
        </div>
        <div class="flex items-center gap-3 text-slate-400">
          <span>KERNEL: <strong class="text-emerald-400">v2.8.0-PURE-SQL-NEXT</strong></span>
          <span :title="pingTitle">PING: <strong class="text-cyan-300">{{ pingDisplay }}</strong></span>
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div class="bg-[#02050e] border border-emerald-500/35 rounded-xl p-3.5 flex flex-col justify-between gap-1.5">
          <div class="flex items-center justify-between">
            <span class="text-[10px] font-extrabold text-emerald-400 uppercase tracking-wider">🛡️ PULSE SENTINEL AI</span>
            <span class="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[9px] font-bold">ONLINE</span>
          </div>
          <div class="text-white font-bold text-xs">SAST &amp; Zero-Trust Audit</div>
          <div class="text-[10px] text-slate-400">Structured Outputs &bull; CVE Guard</div>
        </div>

        <div class="bg-[#02050e] border border-sky-500/35 rounded-xl p-3.5 flex flex-col justify-between gap-1.5">
          <div class="flex items-center justify-between">
            <span class="text-[10px] font-extrabold text-sky-400 uppercase tracking-wider">☁️ GCP CLOUD ARMOR</span>
            <span class="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 text-[9px] font-bold">WAF L7</span>
          </div>
          <div class="text-white font-bold text-xs">DDoS &amp; Edge Rate Shield</div>
          <div class="text-[10px] text-slate-400">Anycast Mitigation &bull; Bot Filter</div>
        </div>

        <div class="bg-[#02050e] border border-purple-500/35 rounded-xl p-3.5 flex flex-col justify-between gap-1.5">
          <div class="flex items-center justify-between">
            <span class="text-[10px] font-extrabold text-purple-400 uppercase tracking-wider">🔐 DKP VAULT LEDGER</span>
            <span class="px-1.5 py-0.5 rounded bg-purple-500/15 text-purple-300 text-[9px] font-bold">SHA-256</span>
          </div>
          <div class="text-white font-bold text-xs">Proof-of-Code Notary</div>
          <div class="text-[10px] text-slate-400">{{ telemetry.vaultBlock ? `Merkle Root • Block ${telemetry.vaultBlock}` : 'Hash-Chained Audit Ledger' }}</div>
        </div>

        <div class="bg-[#02050e] border border-amber-500/35 rounded-xl p-3.5 flex flex-col justify-between gap-1.5">
          <div class="flex items-center justify-between">
            <span class="text-[10px] font-extrabold text-amber-400 uppercase tracking-wider">⚡ NEON &amp; TTEV CORE</span>
            <span class="px-1.5 py-0.5 rounded text-[9px] font-bold" :class="dbBadgeClass">{{ telemetry.dbStatus }}</span>
          </div>
          <div class="text-white font-bold text-xs">Serverless SQL Engine</div>
          <div class="text-[10px] text-slate-400">BEMYAGENT Telemetry &bull; Low Latency</div>
        </div>
      </div>
    </div>
  </section>
</template>