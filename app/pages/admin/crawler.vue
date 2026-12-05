<script setup lang="ts">
import { ref, onMounted } from 'vue'
import DkpAdminShell from '~/components/admin/DkpAdminShell.vue'

definePageMeta({
  middleware: 'admin-only'
})

const isRunning = ref(false)
const isLoadingJobs = ref(false)
const activeSource = ref<'all' | 'hackernews' | 'github' | 'jobs'>('all')
const limitCount = ref(12)
const syncedJobs = ref<any[]>([])
const logs = ref<string[]>([
  '[KERNEL] DKP Crawler Engine v2.6-PURE-SQL pronto.',
  '[INFO] Sorgenti configurate: HackerNews, Reddit Tech, GitHub/GitLab, ItJobs.it, LinkedIn Tech IT, Datapizza & TechCompenso.'
])

async function fetchAdminJobs() {
  isLoadingJobs.value = true
  try {
    const res: any = await $fetch('/api/admin/jobs', {
      query: { _t: Date.now() }
    })
    syncedJobs.value = res?.jobs || res?.data || []
  } catch (err: any) {
    logs.value.unshift(`[${new Date().toLocaleTimeString('it-IT')}] Avviso lettura jobs: ${err?.data?.statusMessage || err?.message || 'Errore'}`)
  } finally {
    isLoadingJobs.value = false
  }
}

async function runCrawler(section: 'all' | 'hackernews' | 'github' | 'jobs') {
  isRunning.value = true
  activeSource.value = section
  logs.value.unshift(`[${new Date().toLocaleTimeString('it-IT')}] Avvio pipeline ingestione "${section}" (limit: ${limitCount.value})...`)

  try {
    const res: any = await $fetch('/api/admin/crawler/run', {
      method: 'POST',
      body: { section, limit: limitCount.value }
    })
    logs.value.unshift(
      `[${new Date().toLocaleTimeString('it-IT')}] Completato! News inserite: ${res?.inserted ?? 0} | Jobs IT salvati: ${res?.jobsSynced ?? 0}.`
    )
    await fetchAdminJobs()
  } catch (err: any) {
    logs.value.unshift(`[${new Date().toLocaleTimeString('it-IT')}] Errore pipeline: ${err?.data?.statusMessage || err?.message || 'Timeout'}`)
  } finally {
    isRunning.value = false
  }
}

onMounted(() => {
  fetchAdminJobs()
})
</script>

<template>
  <DkpAdminShell
    title="DKP Autonomous Crawler Engine"
    subtitle="Ingestione automatizzata di news tech, repository GitHub/GitLab e offerte tech italiane (ItJobs.it, LinkedIn IT, Datapizza, TechCompenso)."
    badge="INGESTION PIPELINE v2.6"
    seo-title="Crawler Engine ? DKP Admin v2.6"
  >
    <template #actions>
      <select v-model.number="limitCount" class="bg-dkp-bg border border-dkp-border text-cyan-300 font-bold px-3 py-2.5 rounded-xl">
        <option :value="6">Batch: 6 item</option>
        <option :value="12">Batch: 12 item</option>
        <option :value="20">Batch: 20 item</option>
      </select>
      <button
        type="button"
        :disabled="isRunning"
        @click="runCrawler('all')"
        class="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold border-none cursor-pointer disabled:opacity-50"
      >
        {{ isRunning ? 'Ingestione in corso...' : 'Esegui Crawler Completo' }}
      </button>
    </template>

    <section class="grid grid-cols-1 md:grid-cols-3 gap-4 font-mono text-xs">
      <div class="bg-dkp-card/95 border border-dkp-border rounded-2xl p-5 card-glow flex flex-col justify-between gap-4">
        <div>
          <span class="text-amber-400 font-bold uppercase text-[10px]">FEED TECH &amp; KERNEL</span>
          <h3 class="text-white font-bold text-base mt-1 mb-1">HackerNews &amp; Reddit Tech</h3>
          <p class="text-slate-400 m-0">Importa le storie tecniche con punteggio pi&ugrave; alto in <code>hn_stories</code>.</p>
        </div>
        <button type="button" :disabled="isRunning" @click="runCrawler('hackernews')" class="w-full py-2.5 rounded-xl bg-dkp-bg border border-amber-500/40 text-amber-300 hover:bg-amber-500/15 font-bold cursor-pointer">
          Avvia Sync Stories
        </button>
      </div>

      <div class="bg-dkp-card/95 border border-dkp-border rounded-2xl p-5 card-glow flex flex-col justify-between gap-4">
        <div>
          <span class="text-cyan-400 font-bold uppercase text-[10px]">OPEN SOURCE RADAR</span>
          <h3 class="text-white font-bold text-base mt-1 mb-1">GitHub &amp; GitLab Trending</h3>
          <p class="text-slate-400 m-0">Scansiona repository Rust, TypeScript, AI e sistemi distribuiti.</p>
        </div>
        <button type="button" :disabled="isRunning" @click="runCrawler('github')" class="w-full py-2.5 rounded-xl bg-dkp-bg border border-cyan-500/40 text-cyan-300 hover:bg-cyan-500/15 font-bold cursor-pointer">
          Avvia Sync GitHub/GitLab
        </button>
      </div>

      <div class="bg-dkp-card/95 border border-dkp-border rounded-2xl p-5 card-glow flex flex-col justify-between gap-4">
        <div>
          <span class="text-emerald-400 font-bold uppercase text-[10px]">ITALIAN TECH CAREERS</span>
          <h3 class="text-white font-bold text-base mt-1 mb-1">ItJobs.it, LinkedIn IT &amp; Datapizza</h3>
          <p class="text-slate-400 m-0">Sincronizza posizioni tech italiane in <code>jobs</code> e nel feed <code>/news?type=jobs</code>.</p>
        </div>
        <button type="button" :disabled="isRunning" @click="runCrawler('jobs')" class="w-full py-2.5 rounded-xl bg-dkp-bg border border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/15 font-bold cursor-pointer">
          Avvia Sync Portali Lavoro IT
        </button>
      </div>
    </section>

    <!-- TELEMETRY LOGS -->
    <section class="bg-[#050814] border border-slate-800 rounded-2xl p-5 font-mono text-xs mt-5">
      <div class="flex items-center justify-between mb-3">
        <span class="text-emerald-400 font-extrabold uppercase tracking-wider">Crawler Telemetry Stream</span>
        <span class="text-slate-500">{{ logs.length }} eventi</span>
      </div>
      <div class="flex flex-col gap-1.5 max-h-48 overflow-y-auto">
        <div v-for="(line, idx) in logs" :key="idx" class="text-slate-300 bg-[#090d16] border border-slate-800/80 px-3 py-1.5 rounded-lg">
          {{ line }}
        </div>
      </div>
    </section>

    <!-- SEZIONE JOBS SINCRONIZZATI NEL DB -->
    <section class="bg-dkp-card/95 border border-dkp-border rounded-2xl p-5 font-mono text-xs mt-5">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div>
          <span class="text-emerald-400 font-bold uppercase text-[10px]">NEONDB TABLE: JOBS</span>
          <h3 class="text-white font-bold text-base m-0 mt-0.5">Offerte Lavoro Tech Sincronizzate ({{ syncedJobs.length }})</h3>
        </div>
        <div class="flex items-center gap-2">
          <button
            type="button"
            :disabled="isLoadingJobs"
            @click="fetchAdminJobs"
            class="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-300 font-bold border border-slate-700 cursor-pointer"
          >
            {{ isLoadingJobs ? 'Aggiornamento...' : 'Aggiorna Lista DB' }}
          </button>
          <NuxtLink to="/admin/jobs" class="px-3.5 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 font-bold no-underline">
            Gestisci in Admin Jobs
          </NuxtLink>
        </div>
      </div>

      <div v-if="syncedJobs.length === 0" class="text-slate-400 bg-[#090d16] border border-slate-800 rounded-xl p-4">
        Nessun annuncio presente nella tabella <code>jobs</code>. Clicca su <strong>Avvia Sync Portali Lavoro IT</strong> per popolare subito ItJobs.it, LinkedIn Tech IT, Datapizza e TechCompenso.
      </div>

      <div v-else class="overflow-x-auto">
        <table class="w-full text-left border-collapse">
          <thead>
            <tr class="border-b border-slate-800 text-slate-400 uppercase text-[10px]">
              <th class="py-2.5 pr-3">ID</th>
              <th class="py-2.5 pr-3">Ruolo Tech</th>
              <th class="py-2.5 pr-3">Azienda / Fonte</th>
              <th class="py-2.5 pr-3">Localit&agrave;</th>
              <th class="py-2.5 pr-3">Modalit&agrave;</th>
              <th class="py-2.5">Link</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="job in syncedJobs" :key="job.id" class="border-b border-slate-800/60 hover:bg-slate-900/50">
              <td class="py-2.5 pr-3 text-slate-500">#{{ job.id }}</td>
              <td class="py-2.5 pr-3 text-white font-bold">{{ job.title }}</td>
              <td class="py-2.5 pr-3 text-cyan-300">{{ job.company }}</td>
              <td class="py-2.5 pr-3 text-slate-300">{{ job.location }}</td>
              <td class="py-2.5 pr-3">
                <span class="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 uppercase text-[10px]">
                  {{ job.type }}
                </span>
              </td>
              <td class="py-2.5">
                <a :href="job.applyUrl" target="_blank" rel="noopener noreferrer" class="text-sky-400 hover:underline font-bold">
                  Apri
                </a>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </DkpAdminShell>
</template>
