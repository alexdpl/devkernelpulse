<!-- app/pages/admin/translator.vue -->
<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import DkpAdminShell from '~/components/admin/DkpAdminShell.vue'

interface StatusRow {
  entityType: string
  locale: string
  qualityStatus: string
  count: number
}

interface CacheRow {
  provider: string
  count: number
}

interface StatusPayload {
  ok: boolean
  sources: {
    publishedBlogPosts: number
    publicNodeThreads: number
  }
  contentTranslations: StatusRow[]
  inlineCacheByProvider: CacheRow[]
}

const ALL_ALT_LOCALES = ['EN', 'ES', 'DE', 'FR', 'PT', 'PL', 'JA', 'ZH'] as const

const status = ref<StatusPayload | null>(null)
const loadingStatus = ref(false)
const statusError = ref('')

const entityType = ref<'blog_post' | 'node_thread'>('blog_post')
const selectedLocales = ref<string[]>(['EN', 'ES', 'DE'])
const batchLimit = ref(2)
const delayMs = ref(400)
const forceRegen = ref(false)
const onlyMissing = ref(true)

const running = ref(false)
const stopRequested = ref(false)
const logs = ref<string[]>([])
const lastSummary = ref<{ translated: number; skipped: number; failed: number } | null>(null)

function pushLog(line: string) {
  const ts = new Date().toLocaleTimeString('it-IT')
  logs.value.unshift(`[${ts}] ${line}`)
  if (logs.value.length > 80) logs.value.pop()
}

function toggleLocale(code: string) {
  const idx = selectedLocales.value.indexOf(code)
  if (idx >= 0) {
    selectedLocales.value.splice(idx, 1)
  } else {
    selectedLocales.value.push(code)
  }
}

async function fetchStatus() {
  loadingStatus.value = true
  statusError.value = ''
  try {
    status.value = await $fetch<StatusPayload>('/api/admin/translator/status')
  } catch (err: any) {
    statusError.value = err?.data?.statusMessage || err?.message || 'Errore lettura stato traduttore'
  } finally {
    loadingStatus.value = false
  }
}

const totals = computed(() => {
  const rows = status.value?.contentTranslations || []
  let verified = 0
  let stale = 0
  let failed = 0
  for (const r of rows) {
    if (r.qualityStatus === 'verified') verified += Number(r.count || 0)
    else if (r.qualityStatus === 'stale') stale += Number(r.count || 0)
    else if (r.qualityStatus === 'failed') failed += Number(r.count || 0)
  }
  return { verified, stale, failed }
})

const totalCacheEntries = computed(() =>
  (status.value?.inlineCacheByProvider || []).reduce((acc, r) => acc + Number(r.count || 0), 0)
)

const matrixRows = computed(() => {
  const rows = status.value?.contentTranslations || []
  const map = new Map<string, { entityType: string; locale: string; verified: number; stale: number; failed: number }>()
  for (const r of rows) {
    const key = `${r.entityType}:${r.locale}`
    const item = map.get(key) || { entityType: r.entityType, locale: r.locale, verified: 0, stale: 0, failed: 0 }
    if (r.qualityStatus === 'verified') item.verified += Number(r.count || 0)
    else if (r.qualityStatus === 'stale') item.stale += Number(r.count || 0)
    else if (r.qualityStatus === 'failed') item.failed += Number(r.count || 0)
    map.set(key, item)
  }
  return Array.from(map.values()).sort((a, b) => a.entityType.localeCompare(b.entityType) || a.locale.localeCompare(b.locale))
})

async function runSingleBatch() {
  if (running.value || selectedLocales.value.length === 0) return
  running.value = true
  stopRequested.value = false
  lastSummary.value = null
  pushLog(`Avvio batch ${entityType.value} [${selectedLocales.value.join(', ')}] limit=${batchLimit.value}...`)
  try {
    const res = await $fetch<any>('/api/admin/translator/backfill', {
      method: 'POST',
      body: {
        entityType: entityType.value,
        locales: [...selectedLocales.value],
        limit: batchLimit.value,
        offset: 0,
        delayMs: delayMs.value,
        force: forceRegen.value,
        onlyMissing: onlyMissing.value
      }
    })
    const s = res?.summary || { translated: 0, skipped: 0, failed: 0 }
    lastSummary.value = s
    pushLog(`Batch completato: translated=${s.translated}, skipped=${s.skipped}, failed=${s.failed}`)
    for (const r of res?.results || []) {
      const target = r.slug || `#${r.entityId}`
      if (r.status === 'translated') {
        pushLog(`OK ${target} [${r.locale}] (${r.provider || 'free'}, cached=${r.chunksCached ?? 0}, new=${r.chunksTranslated ?? 0})`)
      } else if (r.status === 'failed') {
        pushLog(`FAIL ${target} [${r.locale}]: ${String(r.errorMessage || '').slice(0, 120)}`)
      }
    }
    await fetchStatus()
  } catch (err: any) {
    pushLog(`ERRORE batch: ${err?.data?.statusMessage || err?.message || 'Errore sconosciuto'}`)
  } finally {
    running.value = false
  }
}

async function runFullWaveLoop() {
  if (running.value || selectedLocales.value.length === 0) return
  running.value = true
  stopRequested.value = false
  let offset = 0
  let aggT = 0
  let aggS = 0
  let aggF = 0
  pushLog(`Avvio loop completo ${entityType.value} [${selectedLocales.value.join(', ')}]`)

  try {
    while (!stopRequested.value) {
      pushLog(`Batch offset=${offset}, limit=${batchLimit.value}...`)
      const res = await $fetch<any>('/api/admin/translator/backfill', {
        method: 'POST',
        body: {
          entityType: entityType.value,
          locales: [...selectedLocales.value],
          limit: batchLimit.value,
          offset,
          delayMs: delayMs.value,
          force: forceRegen.value,
          onlyMissing: onlyMissing.value
        }
      })
      const s = res?.summary || { translated: 0, skipped: 0, failed: 0 }
      aggT += s.translated
      aggS += s.skipped
      aggF += s.failed
      lastSummary.value = { translated: aggT, skipped: aggS, failed: aggF }
      pushLog(`Offset=${offset} -> T:${s.translated} S:${s.skipped} F:${s.failed}`)
      await fetchStatus()

      if (res?.nextOffset === null || res?.nextOffset === undefined) {
        pushLog('Loop completato: nessun altro record.')
        break
      }
      offset = Number(res.nextOffset)
    }
    if (stopRequested.value) pushLog('Loop interrotto manualmente.')
  } catch (err: any) {
    pushLog(`ERRORE loop: ${err?.data?.statusMessage || err?.message || 'Errore sconosciuto'}`)
  } finally {
    running.value = false
    stopRequested.value = false
  }
}

onMounted(() => {
  void fetchStatus()
})
</script>

<template>
  <DkpAdminShell
    title="DKP Translator Hub"
    subtitle="Stato traduzioni SEO in content_translations, cache per-chunk e backfill OpenRouter :free"
    badge="DKP I18N • CONTENT TRANSLATIONS & OPENROUTER :FREE"
    seo-title="Translator Hub — Admin DevKernelPulse"
    seo-description="Gestione traduzioni SEO multilingua e backfill OpenRouter :free."
  >
    <template #actions>
      <button
        type="button"
        :disabled="loadingStatus"
        @click="fetchStatus"
        class="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-mono text-xs font-bold transition-colors disabled:opacity-50"
      >
        {{ loadingStatus ? 'Aggiornamento...' : 'Aggiorna Stato' }}
      </button>
    </template>

    <div class="space-y-6 font-sans">

      <div v-if="statusError" class="p-4 rounded-xl bg-rose-500/10 border border-rose-500/40 text-rose-200 text-sm font-mono">
        {{ statusError }}
      </div>

      <!-- KPI -->
      <div class="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div class="p-4 rounded-xl bg-[#090d16] border border-slate-800">
          <div class="text-[11px] font-mono uppercase text-slate-400">Blog Pubblicati</div>
          <div class="text-2xl font-black text-white mt-1">{{ status?.sources.publishedBlogPosts ?? '—' }}</div>
        </div>
        <div class="p-4 rounded-xl bg-[#090d16] border border-slate-800">
          <div class="text-[11px] font-mono uppercase text-slate-400">Thread Pubblici</div>
          <div class="text-2xl font-black text-white mt-1">{{ status?.sources.publicNodeThreads ?? '—' }}</div>
        </div>
        <div class="p-4 rounded-xl bg-[#090d16] border border-emerald-500/30">
          <div class="text-[11px] font-mono uppercase text-emerald-400">Verified</div>
          <div class="text-2xl font-black text-emerald-300 mt-1">{{ totals.verified }}</div>
        </div>
        <div class="p-4 rounded-xl bg-[#090d16] border border-amber-500/30">
          <div class="text-[11px] font-mono uppercase text-amber-400">Stale / Failed</div>
          <div class="text-2xl font-black text-amber-300 mt-1">{{ totals.stale }} / {{ totals.failed }}</div>
        </div>
        <div class="p-4 rounded-xl bg-[#090d16] border border-cyan-500/30">
          <div class="text-[11px] font-mono uppercase text-cyan-400">Chunk Cache</div>
          <div class="text-2xl font-black text-cyan-300 mt-1">{{ totalCacheEntries }}</div>
        </div>
      </div>

      <!-- Controlli Backfill -->
      <div class="p-5 rounded-2xl bg-[#090d16] border border-slate-800 space-y-4">
        <h2 class="text-sm font-mono uppercase tracking-wider text-slate-300 m-0">Esegui Batch Backfill</h2>

        <div class="flex flex-wrap items-center gap-4">
          <div class="flex items-center gap-2">
            <label class="text-xs font-mono text-slate-400">Entità:</label>
            <select
              v-model="entityType"
              class="px-3 py-1.5 rounded-lg bg-[#020420] border border-slate-700 text-slate-200 font-mono text-xs"
            >
              <option value="blog_post">blog_post</option>
              <option value="node_thread">node_thread</option>
            </select>
          </div>

          <div class="flex items-center gap-2">
            <label class="text-xs font-mono text-slate-400">Limit:</label>
            <input
              v-model.number="batchLimit"
              type="number"
              min="1"
              max="10"
              class="w-16 px-2 py-1.5 rounded-lg bg-[#020420] border border-slate-700 text-slate-200 font-mono text-xs"
            />
          </div>

          <div class="flex items-center gap-2">
            <label class="text-xs font-mono text-slate-400">Delay ms:</label>
            <input
              v-model.number="delayMs"
              type="number"
              min="0"
              max="5000"
              step="100"
              class="w-20 px-2 py-1.5 rounded-lg bg-[#020420] border border-slate-700 text-slate-200 font-mono text-xs"
            />
          </div>

          <label class="flex items-center gap-1.5 text-xs font-mono text-slate-300 cursor-pointer">
            <input v-model="onlyMissing" type="checkbox" class="accent-emerald-500" />
            Solo mancanti
          </label>
          <label class="flex items-center gap-1.5 text-xs font-mono text-slate-300 cursor-pointer">
            <input v-model="forceRegen" type="checkbox" class="accent-amber-500" />
            Force
          </label>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <span class="text-xs font-mono text-slate-400 mr-1">Lingue:</span>
          <button
            v-for="code in ALL_ALT_LOCALES"
            :key="code"
            type="button"
            @click="toggleLocale(code)"
            :class="[
              'px-2.5 py-1 rounded-lg font-mono text-xs font-bold border transition-colors',
              selectedLocales.includes(code)
                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                : 'bg-[#020420] border-slate-700 text-slate-400 hover:text-white'
            ]"
          >
            {{ code }}
          </button>
        </div>

        <div class="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            :disabled="running || selectedLocales.length === 0"
            @click="runSingleBatch"
            class="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-mono text-xs font-extrabold transition-colors disabled:opacity-50"
          >
            {{ running ? 'In esecuzione...' : 'Esegui 1 Batch' }}
          </button>
          <button
            type="button"
            :disabled="running || selectedLocales.length === 0"
            @click="runFullWaveLoop"
            class="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-mono text-xs font-extrabold transition-colors disabled:opacity-50"
          >
            Avvia Loop Completo
          </button>
          <button
            v-if="running"
            type="button"
            @click="stopRequested = true"
            class="px-4 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/50 text-rose-200 font-mono text-xs font-bold transition-colors"
          >
            Stop dopo batch corrente
          </button>
          <span v-if="lastSummary" class="text-xs font-mono text-slate-300">
            Ultimo riepilogo: <strong class="text-emerald-300">T={{ lastSummary.translated }}</strong> · S={{ lastSummary.skipped }} · <strong class="text-rose-300">F={{ lastSummary.failed }}</strong>
          </span>
        </div>
      </div>

      <!-- Tabella copertura -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div class="p-5 rounded-2xl bg-[#090d16] border border-slate-800 space-y-3 overflow-x-auto">
          <h2 class="text-sm font-mono uppercase tracking-wider text-slate-300 m-0">Copertura per Lingua</h2>
          <table class="w-full text-left font-mono text-xs">
            <thead class="text-slate-400 border-b border-slate-800">
              <tr>
                <th class="py-2 pr-3">Tipo</th>
                <th class="py-2 pr-3">Lingua</th>
                <th class="py-2 pr-3 text-emerald-400">Verified</th>
                <th class="py-2 pr-3 text-amber-400">Stale</th>
                <th class="py-2 text-rose-400">Failed</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-800/60">
              <tr v-for="row in matrixRows" :key="`${row.entityType}-${row.locale}`">
                <td class="py-2 pr-3 text-slate-300">{{ row.entityType }}</td>
                <td class="py-2 pr-3 font-bold text-white">{{ row.locale }}</td>
                <td class="py-2 pr-3 text-emerald-300">{{ row.verified }}</td>
                <td class="py-2 pr-3 text-amber-300">{{ row.stale }}</td>
                <td class="py-2 text-rose-300">{{ row.failed }}</td>
              </tr>
              <tr v-if="matrixRows.length === 0">
                <td colspan="5" class="py-4 text-slate-500 text-center">Nessuna traduzione salvata.</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="p-5 rounded-2xl bg-[#090d16] border border-slate-800 space-y-3">
          <h2 class="text-sm font-mono uppercase tracking-wider text-slate-300 m-0">Cache Chunk per Provider</h2>
          <div class="space-y-2 font-mono text-xs">
            <div
              v-for="item in status?.inlineCacheByProvider || []"
              :key="item.provider"
              class="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-[#020420] border border-slate-800"
            >
              <span class="text-cyan-300 truncate">{{ item.provider }}</span>
              <span class="font-bold text-white">{{ item.count }}</span>
            </div>
            <div v-if="(status?.inlineCacheByProvider || []).length === 0" class="text-slate-500 text-center py-4">
              Cache vuota.
            </div>
          </div>
        </div>
      </div>

      <!-- Log -->
      <div class="p-5 rounded-2xl bg-[#090d16] border border-slate-800 space-y-2">
        <h2 class="text-sm font-mono uppercase tracking-wider text-slate-300 m-0">Log Operativo</h2>
        <div class="bg-[#020420] border border-slate-800 rounded-xl p-3 max-h-64 overflow-y-auto font-mono text-[11px] space-y-1">
          <div v-for="(line, i) in logs" :key="i" class="text-slate-300 break-words">{{ line }}</div>
          <div v-if="logs.length === 0" class="text-slate-500">In attesa di operazioni...</div>
        </div>
      </div>
    </div>
  </DkpAdminShell>
</template>