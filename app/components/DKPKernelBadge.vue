<!-- app/components/DKPKernelBadge.vue -->
<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted, isRef } from 'vue'
import { useRoute } from 'vue-router'
import { useDkpLevel } from '~/composables/useDkpLevel'

const route = useRoute()
const auth: any = useAuthCore() || {}
const {
  xp: displayXp,
  level: displayLevel,
  rankTitle,
  perkTitle,
  apiRateLimit,
  progressPercent,
  syncLevelState
} = useDkpLevel()

const isHovered = ref(false)
const isPinned = ref(false)
const isMeasuring = ref(false)
const wrapperRef = ref<HTMLElement | null>(null)
let leaveTimer: number | null = null

const isExpanded = computed(() => isHovered.value || isPinned.value)

const loadTime = ref<string>('—')
const dbLatency = ref<number | null>(null)
const dbStatus = ref<string>('CONNECTED')
const vaultBlock = ref<string>('—')

const currentUser = computed(() => {
  if (isRef(auth.currentUser)) return auth.currentUser.value
  if (isRef(auth.user)) return auth.user.value
  return auth.currentUser || auth.user || null
})

const isAdmin = computed(() => {
  const u = currentUser.value
  if (!u) return false
  const username = String(u.username || '').toLowerCase()
  const role = String(u.role || '').toLowerCase()
  return Boolean(u.isAdmin || u.is_admin || username === 'alexdpl' || role === 'admin')
})

function handleMouseEnter() {
  if (leaveTimer !== null) {
    window.clearTimeout(leaveTimer)
    leaveTimer = null
  }
  isHovered.value = true
}

function handleMouseLeave() {
  if (leaveTimer !== null) {
    window.clearTimeout(leaveTimer)
  }
  leaveTimer = window.setTimeout(() => {
    isHovered.value = false
  }, 220)
}

function togglePin() {
  isPinned.value = !isPinned.value
  if (isPinned.value) {
    isHovered.value = true
  }
}

function closeDrawer() {
  isPinned.value = false
  isHovered.value = false
}

function handleClickOutside(event: MouseEvent) {
  if (!isPinned.value) return
  if (wrapperRef.value && !wrapperRef.value.contains(event.target as Node)) {
    closeDrawer()
  }
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && isExpanded.value) {
    closeDrawer()
  }
}

function measurePerformance() {
  isMeasuring.value = true
  if (typeof window !== 'undefined' && window.performance) {
    window.setTimeout(() => {
      const perfEntries = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[]
      if (perfEntries.length > 0 && perfEntries[0].duration > 0) {
        const pageLoad = perfEntries[0].duration
        loadTime.value = pageLoad > 1000 ? `${(pageLoad / 1000).toFixed(2)}s` : `${Math.round(pageLoad)}ms`
      } else {
        const now = performance.now()
        loadTime.value = `${Math.max(12, Math.round(now))}ms`
      }
      isMeasuring.value = false
    }, 100)
  }
}

async function syncTelemetryData(forceXp = false) {
  if (currentUser.value?.id) {
    await syncLevelState(forceXp)
  }

  try {
    const res: any = await $fetch('/api/public/metrics')
    const rawLat = res?.database?.latencyMs ?? res?.latencyMs ?? res?.db?.latencyMs
    if (typeof rawLat === 'number' && Number.isFinite(rawLat) && rawLat >= 0) {
      dbLatency.value = Math.round(rawLat)
    }
    dbStatus.value = (res?.database?.badge || res?.dbStatus) ? String(res?.database?.badge || res?.dbStatus) : 'CONNECTED'
    if (res?.vaultBlock) vaultBlock.value = String(res.vaultBlock)
  } catch {
    dbStatus.value = 'UNAVAILABLE'
  }
}

const onXpUpdated = () => {
  void syncLevelState(true)
}

watch(() => route.fullPath, () => { measurePerformance() })
watch(() => currentUser.value?.id, (id) => { if (id) void syncTelemetryData(true) })

onMounted(() => {
  measurePerformance()
  void syncTelemetryData(false)
  window.addEventListener('dkp:xp_updated', onXpUpdated)
  document.addEventListener('click', handleClickOutside, { passive: true })
  document.addEventListener('keydown', handleKeydown)
})

onUnmounted(() => {
  if (leaveTimer !== null) window.clearTimeout(leaveTimer)
  if (typeof window !== 'undefined') window.removeEventListener('dkp:xp_updated', onXpUpdated)
  if (typeof document !== 'undefined') {
    document.removeEventListener('click', handleClickOutside)
    document.removeEventListener('keydown', handleKeydown)
  }
})
</script>

<template>
  <div
    ref="wrapperRef"
    @mouseenter="handleMouseEnter"
    @mouseleave="handleMouseLeave"
    class="fixed bottom-2.5 left-1/2 -translate-x-1/2 z-[99999] font-mono select-none flex flex-col items-center"
  >
    <Transition name="dkp-drawer">
      <div v-if="isExpanded" class="pb-2.5 w-[360px] sm:w-[420px] max-w-[calc(100vw-1.5rem)]">
        <div
          class="bg-[#070c1a]/95 backdrop-blur-xl border rounded-2xl shadow-[0_-14px_45px_rgba(0,0,0,0.92)] p-4 overflow-hidden transition-colors"
          :class="isPinned ? 'border-amber-400/60' : 'border-cyan-400/55'"
        >
          <div class="flex justify-between items-center border-b border-slate-800/90 pb-2.5 mb-3">
            <div class="flex items-center gap-2">
              <svg class="w-4 h-4 shrink-0 filter drop-shadow-[0_0_6px_rgba(16,185,129,0.7)]" viewBox="0 0 32 32" fill="none">
                <path d="M6 10L16 4L26 10L16 16L6 10Z" fill="#10B981" fill-opacity="0.95" />
                <path d="M6 16L16 10L26 16L16 22L6 16Z" fill="#22D3EE" fill-opacity="0.7" />
                <path d="M6 22L16 16L26 22L16 28L6 22Z" fill="#8B5CF6" fill-opacity="0.55" />
              </svg>
              <span class="text-xs font-black text-white tracking-wider">DEV KERNEL PULSE</span>
              <span class="text-[9px] text-emerald-300 bg-emerald-500/15 px-1.5 py-0.5 rounded font-extrabold border border-emerald-500/35">
                v2.8.0-NEXT
              </span>
            </div>

            <div class="flex items-center gap-1.5">
              <button
                type="button"
                @click.stop="togglePin"
                :title="isPinned ? 'Sblocca finestra (torna su hover)' : 'Fissa finestra aperta'"
                class="px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors cursor-pointer"
                :class="isPinned ? 'bg-amber-500/20 text-amber-300 border-amber-400/50' : 'bg-slate-900 text-slate-400 border-slate-700 hover:text-cyan-300 hover:border-cyan-500/40'"
              >
                {{ isPinned ? '📌 FISSA' : '📌 PIN' }}
              </button>
              <button
                type="button"
                @click.stop="closeDrawer"
                aria-label="Chiudi telemetrie"
                class="w-6 h-6 rounded-md flex items-center justify-center text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 text-xs font-bold cursor-pointer transition-colors bg-transparent border-none"
              >
                ✕
              </button>
            </div>
          </div>

          <div class="p-3 mb-3 bg-gradient-to-r from-emerald-950/50 via-[#091224] to-amber-950/35 border border-emerald-500/35 rounded-xl space-y-2">
            <div class="flex justify-between items-center">
              <span class="text-emerald-300 text-xs font-bold flex items-center gap-1.5">
                <span>⚡</span> {{ rankTitle }}
              </span>
              <span class="text-emerald-400 text-xs font-black">
                {{ displayXp }} XP
                <span class="text-[10px] text-amber-300 font-extrabold ml-1">(Lv.{{ displayLevel }})</span>
              </span>
            </div>
            <div class="w-full h-1.5 bg-slate-900 rounded-full overflow-hidden">
              <div
                class="h-full bg-gradient-to-r from-amber-400 via-emerald-400 to-cyan-400 rounded-full transition-all duration-500"
                :style="{ width: `${progressPercent}%` }"
              ></div>
            </div>
            <div class="flex justify-between items-center text-[10px] text-slate-400">
              <span>Perk: <strong class="text-cyan-300">{{ perkTitle }}</strong></span>
              <span class="text-amber-300 font-bold">{{ apiRateLimit }}</span>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-2 mb-3 text-[11px]">
            <div class="bg-[#030712] border border-violet-500/35 rounded-xl p-2.5 flex flex-col gap-1">
              <div class="flex items-center justify-between">
                <span class="text-[9px] font-extrabold text-violet-300 uppercase">🛡️ SENTINEL NET</span>
                <span class="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
              </div>
              <span class="text-white font-bold text-[11px]">SAST &amp; Zero-Trust</span>
              <span class="text-[9px] text-emerald-400 font-bold">ACTIVE &bull; CVE Guard</span>
            </div>

            <div class="bg-[#030712] border border-violet-500/35 rounded-xl p-2.5 flex flex-col gap-1">
              <div class="flex items-center justify-between">
                <span class="text-[9px] font-extrabold text-violet-300 uppercase">🤖 BEMYAGENT.MD</span>
                <span class="px-1 rounded bg-violet-500/20 text-violet-200 text-[8px] font-black">TTEV</span>
              </div>
              <span class="text-white font-bold text-[11px]">Federated AI Policy</span>
              <span class="text-[9px] text-cyan-300 font-bold">SHA-256 Fingerprint</span>
            </div>

            <div class="bg-[#030712] border border-emerald-500/35 rounded-xl p-2.5 flex flex-col gap-1">
              <div class="flex items-center justify-between">
                <span class="text-[9px] font-extrabold text-emerald-300 uppercase">🔐 VAULT LEDGER</span>
                <span class="px-1 rounded bg-emerald-500/15 text-emerald-300 text-[8px] font-black">SHA-256</span>
              </div>
              <span class="text-white font-bold text-[11px]">Proof-of-Code Notary</span>
              <span class="text-[9px] text-slate-400">Block {{ vaultBlock }}</span>
            </div>

            <div class="bg-[#030712] border border-cyan-500/35 rounded-xl p-2.5 flex flex-col gap-1">
              <div class="flex items-center justify-between">
                <span class="text-[9px] font-extrabold text-cyan-300 uppercase">☁️ CLOUD ARMOR</span>
                <span class="px-1 rounded bg-cyan-500/15 text-cyan-300 text-[8px] font-black">WAF L7</span>
              </div>
              <span class="text-white font-bold text-[11px]">europe-west4 Edge</span>
              <span class="text-[9px] text-slate-400">Bot &amp; DDoS Shield</span>
            </div>
          </div>

          <div class="flex flex-col gap-2 bg-[#030712]/90 border border-slate-800/90 rounded-xl p-3 text-xs">
            <div class="flex justify-between items-center">
              <span class="text-slate-400">⚡ Page Hydration:</span>
              <span class="text-emerald-400 font-extrabold">{{ loadTime }}</span>
            </div>
            <div class="flex justify-between items-center">
              <span class="text-slate-400">🗄️ Neon DB (Pure SQL):</span>
              <span class="text-cyan-300 font-extrabold">{{ dbLatency !== null ? `${dbLatency}ms` : '—' }} &bull; {{ dbStatus }}</span>
            </div>
            <div class="flex justify-between items-center">
              <span class="text-slate-400">📧 DKP Mail Nexus 2.8:</span>
              <span class="text-emerald-300 bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.5 rounded text-[10px] font-bold">
                RESEND &rarr; BREVO
              </span>
            </div>
          </div>

          <div class="grid grid-cols-3 gap-1.5 mt-3 text-[10px] font-bold text-center">
            <NuxtLink to="/docs/ecosystem" @click="closeDrawer" class="py-1.5 rounded-lg bg-[#030712] border border-violet-500/30 text-violet-300 hover:border-violet-400 no-underline transition-colors">BEMYAGENT</NuxtLink>
            <NuxtLink to="/nodes/n/blockchain-vault" @click="closeDrawer" class="py-1.5 rounded-lg bg-[#030712] border border-emerald-500/30 text-emerald-300 hover:border-emerald-400 no-underline transition-colors">Vault Ledger</NuxtLink>
            <NuxtLink to="/status" @click="closeDrawer" class="py-1.5 rounded-lg bg-[#030712] border border-cyan-500/30 text-cyan-300 hover:border-cyan-400 no-underline transition-colors">API Status</NuxtLink>
          </div>

          <div class="mt-3 border-t border-slate-800/90 pt-2 text-center">
            <span class="text-[10px] text-slate-400 block">Built by <strong class="text-slate-200">Alessandro De Paola</strong> &amp; Gemini AI</span>
            <span class="text-[9px] text-violet-400 block mt-0.5">Protected by Sentinel Network&copy; &amp; BEMYAGENT.md v2.8.0-PURE-SQL-NEXT</span>
          </div>
        </div>
      </div>
    </Transition>

    <button
      type="button"
      @click="togglePin"
      :aria-expanded="isExpanded"
      title="Passa il mouse per espandere le telemetrie DKP • Clicca per fissare"
      class="group flex items-center justify-center bg-[#060b18]/95 backdrop-blur-xl border px-3.5 py-1.5 rounded-full text-slate-100 cursor-pointer shadow-[0_8px_28px_rgba(0,0,0,0.85)] transition-all duration-300"
      :class="[
        isPinned ? 'border-amber-400/75 shadow-[0_0_20px_rgba(245,158,11,0.28)]' : isExpanded ? 'border-cyan-400/75 shadow-[0_0_20px_rgba(34,211,238,0.28)]' : 'border-emerald-500/45 hover:border-cyan-400',
        isMeasuring ? 'scale-105' : ''
      ]"
    >
      <svg class="w-4 h-4 shrink-0 filter drop-shadow-[0_0_6px_rgba(16,185,129,0.75)] transition-transform duration-300 group-hover:scale-110" viewBox="0 0 32 32" fill="none">
        <path d="M6 10L16 4L26 10L16 16L6 10Z" fill="#10B981" fill-opacity="0.95" />
        <path d="M6 16L16 10L26 16L16 22L6 16Z" fill="#22D3EE" fill-opacity="0.7" />
        <path d="M6 22L16 16L26 22L16 28L6 22Z" fill="#8B5CF6" fill-opacity="0.55" />
      </svg>

      <div
        class="overflow-hidden flex items-center transition-all duration-300 ease-out"
        :class="isExpanded ? 'max-w-[360px] opacity-100 ml-2.5 gap-2' : 'max-w-0 opacity-0 ml-0 gap-0'"
      >
        <span class="text-[11px] font-black text-emerald-400 whitespace-nowrap">DKP v2.8.0</span>
        <span class="text-slate-700 text-xs">|</span>
        <span class="text-[11px] font-bold text-amber-300 whitespace-nowrap">Lv.{{ displayLevel }}</span>
        <span class="text-slate-700 text-xs">|</span>
        <span class="text-[11px] font-bold text-cyan-300 whitespace-nowrap">{{ dbLatency !== null ? `${dbLatency}ms` : '—' }}</span>
        <span class="text-slate-700 text-xs">|</span>
        <span class="text-[10px] font-extrabold text-violet-300 whitespace-nowrap">SENTINEL</span>
      </div>

      <div class="relative w-2.5 h-2.5 flex items-center justify-center shrink-0" :class="isExpanded ? 'ml-2.5' : 'ml-2'">
        <span class="w-1.5 h-1.5 rounded-full" :class="isPinned ? 'bg-amber-400 shadow-[0_0_8px_#fbbf24]' : 'bg-cyan-400 shadow-[0_0_8px_#22d3ee]'"></span>
        <span class="absolute w-3 h-3 border rounded-full animate-ping opacity-60" :class="isPinned ? 'border-amber-400' : 'border-cyan-400'"></span>
      </div>
    </button>
  </div>
</template>

<style scoped>
.dkp-drawer-enter-active, .dkp-drawer-leave-active { transition: all 0.22s cubic-bezier(0.16, 1, 0.3, 1); }
.dkp-drawer-enter-from, .dkp-drawer-leave-to { opacity: 0; transform: translateY(10px) scale(0.97); }
</style>