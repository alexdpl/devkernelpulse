<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import DkpLayout from '~/components/DkpLayout.vue'

interface JobItem {
  id: number
  title: string
  company: string | null
  location: string | null
  type: string | null
  salary: string | null
  tags: string[]
  url: string | null
  createdAt: string | null
}

const route = useRoute()
const router = useRouter()
const page = computed(() => Math.max(1, Number(route.query.page) || 1))

useDkpSeo({
  title: 'Tech & Engineering Jobs — DevKernelPulse',
  description: 'Posizioni aperte per software engineer, Cloud Infrastructure, AI e DevOps su DevKernelPulse.',
  canonicalPath: '/jobs'
})

const { data: res, pending, error, refresh } = await useAsyncData(
  () => `dkp-jobs-page-${page.value}`,
  () => $fetch<{ success: boolean; data: JobItem[]; pagination: { page: number; limit: number; hasMore: boolean } }>('/api/jobs', {
    query: { page: page.value, limit: 15 }
  }),
  { watch: [page] }
)

const jobs = computed<JobItem[]>(() => (Array.isArray(res.value?.data) ? res.value!.data : []))
const hasMore = computed(() => Boolean(res.value?.pagination?.hasMore))
const loadFailed = computed(() => Boolean(error.value) || res.value?.success === false)
const filterText = ref('')

const filteredJobs = computed(() => {
  const q = filterText.value.trim().toLowerCase()
  if (!q) return jobs.value
  return jobs.value.filter((j) =>
    [j.title, j.company, j.location, j.type, ...(j.tags || [])]
      .filter(Boolean)
      .some((v) => String(v).toLowerCase().includes(q))
  )
})

function formatDate(raw: string | null): string {
  if (!raw) return ''
  const d = new Date(raw)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('it-IT')
}

async function goToPage(nextPage: number) {
  const target = Math.max(1, nextPage)
  await router.push(target > 1 ? { path: '/jobs', query: { page: String(target) } } : { path: '/jobs' })
}

watch(page, () => { filterText.value = '' })
</script>

<template>
  <DkpLayout :hide-section-header="true" :show-sidebar-ads="false">
    <div class="max-w-5xl mx-auto px-4 py-8 space-y-6">
      <header class="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-800 pb-6">
        <div class="space-y-2">
          <p class="font-mono text-xs uppercase tracking-widest text-amber-400 m-0">DKP Career Hub</p>
          <h1 class="text-3xl font-black text-white m-0">Tech &amp; Engineering Jobs</h1>
          <p class="text-slate-400 text-sm m-0">
            Posizioni tecniche curate dalla redazione e sincronizzate da sorgenti open-source e partner verificati.
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <NuxtLink
            to="/bounties"
            class="px-4 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 font-mono text-xs font-bold no-underline hover:bg-emerald-500/25 transition-colors"
          >
            Esplora Bounties ($PULSE)
          </NuxtLink>
          <input
            v-model="filterText"
            type="search"
            placeholder="Filtra per ruolo, azienda o stack..."
            class="px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs font-mono focus:outline-none focus:border-amber-400 min-w-[220px]"
          >
        </div>
      </header>

      <div v-if="pending" class="space-y-3">
        <div v-for="n in 4" :key="n" class="h-24 rounded-2xl bg-slate-900/60 border border-slate-800 animate-pulse" />
      </div>

      <div
        v-else-if="loadFailed"
        class="rounded-2xl bg-rose-950/30 border border-rose-500/40 p-6 text-rose-200 space-y-3"
      >
        <p class="font-mono text-sm font-bold m-0">Impossibile caricare le offerte in questo momento.</p>
        <button
          type="button"
          class="px-4 py-2 rounded-xl bg-rose-500/20 border border-rose-400/40 text-rose-100 text-xs font-mono font-bold cursor-pointer hover:bg-rose-500/30"
          @click="refresh()"
        >
          Riprova
        </button>
      </div>

      <div
        v-else-if="filteredJobs.length === 0"
        class="rounded-2xl bg-slate-900/50 border border-slate-800 p-8 text-center space-y-3"
      >
        <p class="text-slate-200 font-bold m-0">
          {{ filterText ? 'Nessuna offerta corrisponde al filtro.' : 'Nessuna posizione aperta pubblicata al momento.' }}
        </p>
        <p class="text-slate-400 text-sm m-0">
          Nel frattempo puoi contribuire alle issue open-source e guadagnare $PULSE nella sezione Bounties.
        </p>
      </div>

      <div v-else class="space-y-3">
        <article
          v-for="job in filteredJobs"
          :key="job.id"
          class="rounded-2xl bg-slate-900/70 border border-slate-800 hover:border-amber-500/40 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors"
        >
          <div class="space-y-1.5 min-w-0">
            <h2 class="text-base sm:text-lg font-bold text-white m-0 break-words">{{ job.title }}</h2>
            <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono text-slate-400">
              <span v-if="job.company" class="text-slate-200">{{ job.company }}</span>
              <span v-if="job.location">{{ job.location }}</span>
              <span v-if="job.type" class="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-300 uppercase">
                {{ job.type }}
              </span>
              <span v-if="formatDate(job.createdAt)">{{ formatDate(job.createdAt) }}</span>
            </div>
          </div>

          <a
            v-if="job.url && /^https?:\/\//i.test(job.url)"
            :href="job.url"
            target="_blank"
            rel="noopener noreferrer"
            class="shrink-0 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-mono text-xs font-extrabold no-underline text-center transition-colors"
          >
            Candidati ↗
          </a>
        </article>
      </div>

      <nav v-if="page > 1 || hasMore" class="flex items-center justify-between pt-4 border-t border-slate-800">
        <button
          type="button"
          :disabled="page <= 1"
          class="px-4 py-2 rounded-xl border border-slate-700 bg-slate-900 text-slate-200 text-xs font-mono font-bold cursor-pointer disabled:opacity-40"
          @click="goToPage(page - 1)"
        >
          ← Precedente
        </button>
        <span class="text-xs font-mono text-slate-400">Pagina {{ page }}</span>
        <button
          type="button"
          :disabled="!hasMore"
          class="px-4 py-2 rounded-xl border border-slate-700 bg-slate-900 text-slate-200 text-xs font-mono font-bold cursor-pointer disabled:opacity-40"
          @click="goToPage(page + 1)"
        >
          Successiva →
        </button>
      </nav>
    </div>
  </DkpLayout>
</template>
