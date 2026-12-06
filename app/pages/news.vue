<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useRoute } from 'vue-router'
import DkpHomeTelemetry from '~/components/DkpHomeTelemetry.vue'
import DkpRelatedBlogWidget from '~/components/widgets/DkpRelatedBlogWidget.vue'
import DkpRelatedNodesWidget from '~/components/widgets/DkpRelatedNodesWidget.vue'
import DkpAdStrip from '~/components/DkpAdStrip.vue'
import DkpAdsWidget from '~/components/ads/DkpAdsWidget.vue'

const route = useRoute()

useDkpSeo({
  title: 'DKP News & Crawler AI — Stream Tecnologico Sentinel | DevKernelPulse',
  description: 'Notizie tecnologiche in tempo reale filtrate e tradotte da Trinity AI, validate da Sentinel Score e archiviate su Neon Pure SQL.',
  type: 'collection',
  canonicalPath: '/news'
})

const heroCards = [
  {
    to: '/news',
    icon: '🤖',
    badge: 'ACTIVE STREAM',
    badgeClass: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/35',
    title: 'DKP News & Crawler AI',
    desc: 'Segnali tech HN + Reddit + Jobs IT filtrati e tradotti da Trinity AI'
  },
  {
    to: '/nodes',
    icon: '💬',
    badge: 'COMMUNITY',
    badgeClass: 'bg-violet-500/15 text-violet-300 border-violet-500/35',
    title: 'DKP Talks Hub',
    desc: 'Nodi tematici, architetture, bounty e discussioni tecniche'
  },
  {
    to: '/tools',
    icon: '🛠️',
    badge: 'SECURITY & DEV',
    badgeClass: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35',
    title: 'Developer Tools',
    desc: 'Utility crittografiche, audit SAST e diagnostica per ingegneri'
  },
  {
    to: '/blog',
    icon: '📝',
    badge: 'VAULT VERIFIED',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
    title: 'DKP Editorial Hub',
    desc: 'Deep-dive tecnici con certificazione SHA-256 immutabile'
  }
]

const PAGE_SIZE = 10
const activeTab = ref<'top' | 'show' | 'ask' | 'jobs'>('top')
const currentPage = ref<number>(Math.max(1, Number(route.query.page || 1) || 1))
const searchQuery = ref<string>(String(route.query.q || ''))
const debouncedSearch = ref<string>(searchQuery.value.trim())
const copiedId = ref<string | null>(null)
const isRefreshingLive = ref<boolean>(false)
const liveStatusBanner = ref<string>('')
const cacheNonce = ref<number>(Date.now())
const feedSectionRef = ref<HTMLElement | null>(null)

let searchDebounceTimer: ReturnType<typeof setTimeout> | null = null
watch(searchQuery, (val) => {
  if (searchDebounceTimer) clearTimeout(searchDebounceTimer)
  searchDebounceTimer = setTimeout(() => {
    debouncedSearch.value = val.trim()
    currentPage.value = 1
  }, 280)
})

const { data: newsRes, pending, refresh } = await useFetch<any>('/api/news', {
  key: () => `dkp-news-feed-${activeTab.value}-p${currentPage.value}-q${debouncedSearch.value}-${cacheNonce.value}`,
  query: () => ({
    type: activeTab.value,
    page: currentPage.value,
    limit: PAGE_SIZE,
    q: debouncedSearch.value || undefined,
    _t: cacheNonce.value
  }),
  watch: [activeTab, currentPage, debouncedSearch, cacheNonce]
})

const rawItems = computed<any[]>(() => {
  const raw = newsRes.value
  return raw?.data || raw?.items || (Array.isArray(raw) ? raw : [])
})

const serverTotal = computed<number | null>(() => {
  const raw = newsRes.value
  const t = raw?.total ?? raw?.pagination?.total
  return typeof t === 'number' && !Number.isNaN(t) ? t : null
})

const filteredItems = computed<any[]>(() => {
  const q = searchQuery.value.toLowerCase().trim()
  if (!q) return rawItems.value
  return rawItems.value.filter(
    (item: any) =>
      String(item.title || '').toLowerCase().includes(q) ||
      String(item.summary_it || '').toLowerCase().includes(q) ||
      String(item.author || '').toLowerCase().includes(q) ||
      String(item.domain || '').toLowerCase().includes(q)
  )
})

const totalItemsCount = computed<number>(() => {
  if (serverTotal.value !== null) return serverTotal.value
  return filteredItems.value.length
})

const totalPages = computed<number>(() => {
  return Math.max(1, Math.ceil(totalItemsCount.value / PAGE_SIZE))
})

const paginatedItems = computed<any[]>(() => {
  // Se il backend ha già paginato restituendo <= PAGE_SIZE elementi con total > PAGE_SIZE, usiamo direttamente i dati
  if (serverTotal.value !== null && rawItems.value.length <= PAGE_SIZE) {
    return filteredItems.value.slice(0, PAGE_SIZE)
  }
  const start = (currentPage.value - 1) * PAGE_SIZE
  return filteredItems.value.slice(start, start + PAGE_SIZE)
})

const visiblePageNumbers = computed<(number | '...')[]>(() => {
  const total = totalPages.value
  const current = currentPage.value
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1)
  }
  const pages: (number | '...')[] = [1]
  if (current > 3) pages.push('...')
  const start = Math.max(2, current - 1)
  const end = Math.min(total - 1, current + 1)
  for (let p = start; p <= end; p++) {
    pages.push(p)
  }
  if (current < total - 2) pages.push('...')
  pages.push(total)
  return pages
})

function selectTab(tab: 'top' | 'show' | 'ask' | 'jobs') {
  activeTab.value = tab
  currentPage.value = 1
}

function goToPage(page: number) {
  const target = Math.min(Math.max(1, page), totalPages.value)
  if (target === currentPage.value) return
  currentPage.value = target
  if (import.meta.client && feedSectionRef.value) {
    feedSectionRef.value.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
}

async function handleLiveStreamRefresh() {
  if (isRefreshingLive.value) return
  isRefreshingLive.value = true
  liveStatusBanner.value = ''
  try {
    currentPage.value = 1
    cacheNonce.value = Date.now()
    await refresh()
    const nowTime = new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    liveStatusBanner.value = `Stream sincronizzato alle ${nowTime} • ${totalItemsCount.value} segnali indicizzati`
    setTimeout(() => {
      liveStatusBanner.value = ''
    }, 4000)
  } finally {
    isRefreshingLive.value = false
  }
}

function canonicalStoryLink(item: any): string {
  return item?.slug ? `/news/${item.slug}` : `/item/${item.id}`
}

function isJobItem(item: any): boolean {
  return String(item?.type || '').toLowerCase() === 'jobs' || activeTab.value === 'jobs'
}

function getCardFallbackSummary(item: any): string {
  if (item?.summary_it) return item.summary_it
  if (isJobItem(item)) {
    return `Posizione Tech verificata dal crawler Sentinel Jobs Network: ${item.title}`
  }
  return `Segnale tecnologico indicizzato e validato da Trinity AI: ${item.title}`
}

function getCardTags(item: any): string[] {
  if (Array.isArray(item?.tags) && item.tags.length > 0) {
    return item.tags.slice(0, 2).map((t: any) => String(t).replace(/^#/, ''))
  }
  if (isJobItem(item)) return ['JobsIT', 'TechCareer']
  const dom = String(item?.domain || '')
  if (dom && dom !== 'news.ycombinator.com') return ['Tech', dom.split('.')[0]]
  return ['SentinelAI', 'Tech']
}

async function copyShareLink(item: any) {
  if (!import.meta.client) return
  const url = `${window.location.origin}${canonicalStoryLink(item)}`
  await navigator.clipboard?.writeText(url).catch(() => null)
  copiedId.value = String(item.id)
  setTimeout(() => {
    if (copiedId.value === String(item.id)) copiedId.value = null
  }, 1800)
}
</script>

<template>
  <div class="bg-dkp-bg text-dkp-text font-display min-h-screen bg-grid-pattern relative">
    <DkpHomeTelemetry />

    <!-- HERO SECTION SPECULARE ALLA HOME -->
    <section class="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 pt-10 pb-4 text-center">
      <div class="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-dkp-card border border-dkp-border font-mono text-xs text-dkp-accent font-bold mb-6 card-glow">
        <span class="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
        <span>DKP TECH FEED &bull; REALTIME AI CRAWLER V2.6-PURE-SQL</span>
      </div>

      <h1 class="text-4xl sm:text-5xl md:text-6xl font-extrabold tracking-tight leading-tight m-0 mb-5">
        <span class="text-white">Segnali Tech &amp; </span>
        <span class="bg-gradient-to-r from-emerald-400 via-cyan-400 to-violet-400 bg-clip-text text-transparent">
          Trinity AI Newsroom
        </span>
      </h1>

      <p class="text-slate-300 text-base sm:text-lg max-w-3xl mx-auto leading-relaxed mb-10">
        Notizie tecnologiche, repository e opportunita&apos; ingegneristiche in tempo reale arricchite con sintesi in italiano di Trinity AI, validate da Sentinel Score e archiviate su Neon PostgreSQL.
      </p>

      <!-- 4 CARD PRINCIPALI -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-left mb-6">
        <NuxtLink
          v-for="card in heroCards"
          :key="card.to"
          :to="card.to"
          :class="[
            'bg-dkp-card/95 border rounded-2xl p-5 no-underline transition-all card-glow group flex flex-col justify-between gap-4',
            card.to === '/news' ? 'border-emerald-400/60 shadow-[0_0_20px_rgba(16,185,129,0.14)]' : 'border-dkp-border hover:border-cyan-400/60'
          ]"
        >
          <div class="flex items-center justify-between">
            <span class="text-2xl">{{ card.icon }}</span>
            <span :class="['font-mono text-[10px] font-bold px-2.5 py-0.5 rounded-md border uppercase', card.badgeClass]">
              {{ card.badge }}
            </span>
          </div>
          <div>
            <h2 class="text-base font-bold text-white group-hover:text-dkp-accent transition-colors flex items-center justify-between m-0 mb-1.5">
              <span>{{ card.title }}</span>
              <span class="text-slate-400 group-hover:text-dkp-accent transition-transform group-hover:translate-x-1">&rarr;</span>
            </h2>
            <p class="text-xs text-slate-300 leading-relaxed m-0">{{ card.desc }}</p>
          </div>
        </NuxtLink>
      </div>

      <!-- 3 METRICHE KPI -->
      <div class="grid grid-cols-1 md:grid-cols-3 gap-4 text-left">
        <div class="bg-dkp-card/95 border border-dkp-border rounded-2xl p-5 flex items-center gap-4 card-glow">
          <div class="w-12 h-12 rounded-xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center text-2xl shrink-0">🤖</div>
          <div>
            <div class="text-2xl sm:text-3xl font-extrabold text-white font-mono">Trinity AI</div>
            <div class="text-[11px] font-mono text-slate-300 uppercase tracking-wider">SINTESI &amp; TRADUZIONE REALTIME</div>
          </div>
        </div>

        <div class="bg-dkp-card/95 border border-dkp-border rounded-2xl p-5 flex items-center gap-4 card-glow">
          <div class="w-12 h-12 rounded-xl bg-violet-500/15 border border-violet-400/35 flex items-center justify-center text-2xl shrink-0">🛡️</div>
          <div>
            <div class="text-2xl sm:text-3xl font-extrabold text-white font-mono">SAST 100%</div>
            <div class="text-[11px] font-mono text-slate-300 uppercase tracking-wider">FILTRO ANTI-PHISHING SENTINEL</div>
          </div>
        </div>

        <div class="bg-dkp-card/95 border border-dkp-border rounded-2xl p-5 flex items-center gap-4 card-glow">
          <div class="w-12 h-12 rounded-xl bg-emerald-500/15 border border-emerald-400/35 flex items-center justify-center text-2xl shrink-0">⚡</div>
          <div>
            <div class="flex items-center gap-2">
              <span class="text-2xl sm:text-3xl font-extrabold text-white font-mono">Pure SQL</span>
              <span class="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-500/15 text-dkp-pass border border-emerald-500/35">
                INDEXED
              </span>
            </div>
            <div class="text-[11px] font-mono text-slate-300 uppercase tracking-wider">NEON POSTGRESQL STREAM</div>
          </div>
        </div>
      </div>
    </section>

    <!-- LAYOUT CON SIDEBAR + GRIGLIA CARD CRAWLER + BLOG & NODES -->
    <DkpLayout :hide-section-header="true" :show-sidebar-ads="true">
      <!-- 1. Barra Filtri + Griglia Card Crawler AI + Paginazione 10/pagina -->
      <section ref="feedSectionRef" class="space-y-4">
        <div class="bg-dkp-card/95 border border-emerald-500/30 rounded-2xl p-4 card-glow space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-2 font-mono text-xs">
              <button
                type="button"
                @click="selectTab('top')"
                :class="[
                  'px-3 py-1.5 rounded-xl font-extrabold border cursor-pointer transition-colors',
                  activeTab === 'top' ? 'bg-emerald-500 text-slate-950 border-emerald-400' : 'bg-dkp-bg text-slate-300 border-dkp-border hover:border-emerald-500/40'
                ]"
              >
                Tutti
              </button>
              <button
                type="button"
                @click="selectTab('show')"
                :class="[
                  'px-3 py-1.5 rounded-xl font-extrabold border cursor-pointer transition-colors',
                  activeTab === 'show' ? 'bg-cyan-500 text-slate-950 border-cyan-400' : 'bg-dkp-bg text-slate-300 border-dkp-border hover:border-cyan-500/40'
                ]"
              >
                Show DKP
              </button>
              <button
                type="button"
                @click="selectTab('ask')"
                :class="[
                  'px-3 py-1.5 rounded-xl font-extrabold border cursor-pointer transition-colors',
                  activeTab === 'ask' ? 'bg-violet-500 text-white border-violet-400' : 'bg-dkp-bg text-slate-300 border-dkp-border hover:border-violet-500/40'
                ]"
              >
                Ask DKP
              </button>
              <button
                type="button"
                @click="selectTab('jobs')"
                :class="[
                  'px-3 py-1.5 rounded-xl font-extrabold border cursor-pointer transition-colors',
                  activeTab === 'jobs' ? 'bg-amber-500 text-slate-950 border-amber-400' : 'bg-dkp-bg text-slate-300 border-dkp-border hover:border-amber-500/40'
                ]"
              >
                Jobs IT
              </button>
            </div>

            <button
              type="button"
              :disabled="isRefreshingLive || pending"
              @click="handleLiveStreamRefresh"
              class="px-3.5 py-1.5 rounded-xl bg-dkp-bg hover:bg-emerald-500/15 disabled:opacity-60 border border-emerald-500/45 text-emerald-400 font-mono text-xs font-extrabold cursor-pointer transition-all inline-flex items-center gap-2"
            >
              <span :class="['inline-block w-2 h-2 rounded-full bg-emerald-400', (isRefreshingLive || pending) ? 'animate-ping' : '']"></span>
              <span>{{ (isRefreshingLive || pending) ? 'Aggiornamento Live...' : 'Aggiorna Stream Live' }}</span>
            </button>
          </div>

          <div v-if="liveStatusBanner" class="px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 font-mono text-[11px] font-bold">
            ✓ {{ liveStatusBanner }}
          </div>

          <div class="flex flex-col sm:flex-row sm:items-center gap-2">
            <input
              v-model="searchQuery"
              type="text"
              placeholder="Cerca per tecnologia o parola chiave (es. Rust, Docker, AI, SQL, Remote)..."
              class="flex-1 bg-dkp-bg border border-dkp-border focus:border-cyan-400 text-white px-3.5 py-2 rounded-xl font-mono text-xs outline-none box-border"
            />
            <div class="font-mono text-[11px] text-slate-400 px-2 shrink-0">
              Pagina <strong class="text-white">{{ currentPage }}</strong> di <strong class="text-white">{{ totalPages }}</strong>
              <span class="text-slate-500"> ({{ totalItemsCount }} totali)</span>
            </div>
          </div>
        </div>

        <div v-if="pending && paginatedItems.length === 0" class="bg-dkp-card border border-dkp-border rounded-2xl p-10 text-center font-mono text-xs text-emerald-400 animate-pulse">
          Caricamento card del Crawler AI dal database Pure SQL...
        </div>

        <div v-else-if="paginatedItems.length === 0" class="bg-dkp-card border border-dkp-border rounded-2xl p-10 text-center space-y-3">
          <div class="font-mono text-sm font-bold text-white">Nessun segnale trovato per questo filtro</div>
          <p class="text-xs text-slate-400 m-0">Prova a reimpostare la ricerca oppure cambia canale dal menu in alto.</p>
          <button
            type="button"
            @click="() => { searchQuery = ''; debouncedSearch = ''; currentPage = 1; refresh() }"
            class="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-mono text-xs font-extrabold border-none cursor-pointer"
          >
            Reimposta Filtri
          </button>
        </div>

        <template v-else>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <article
              v-for="item in paginatedItems"
              :key="item.id"
              class="bg-[#050a18]/95 border border-slate-800 hover:border-cyan-400/60 rounded-2xl p-5 card-glow transition-all flex flex-col justify-between gap-4"
            >
              <div class="space-y-3">
                <!-- Header Card: NEWS/JOBS + AI 60% + pts -->
                <div class="flex items-center justify-between gap-2 font-mono text-[11px]">
                  <span
                    :class="[
                      'px-2.5 py-0.5 rounded border font-extrabold uppercase',
                      isJobItem(item)
                        ? 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                        : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                    ]"
                  >
                    {{ isJobItem(item) ? 'JOBS IT' : (item.type || 'NEWS') }}
                  </span>
                  <div class="flex items-center gap-2">
                    <span class="px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/35 font-bold">
                      AI {{ item.tech_score || 60 }}%
                    </span>
                    <span class="text-amber-300 font-bold">{{ item.points || item.score || 0 }} pts</span>
                  </div>
                </div>

                <!-- Titolo Card -->
                <NuxtLink
                  :to="canonicalStoryLink(item)"
                  class="text-base font-extrabold text-sky-400 hover:text-cyan-300 no-underline block leading-snug line-clamp-3"
                >
                  {{ item.title }}
                </NuxtLink>

                <!-- Sintesi AI -->
                <p class="text-slate-300 text-xs leading-relaxed m-0 line-clamp-3">
                  {{ getCardFallbackSummary(item) }}
                </p>
              </div>

              <div class="space-y-3 pt-1">
                <!-- Tag -->
                <div class="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                  <span
                    v-for="tag in getCardTags(item)"
                    :key="tag"
                    class="px-2 py-0.5 rounded bg-[#081226] border border-slate-700/80 text-sky-400 font-bold"
                  >
                    #{{ tag }}
                  </span>
                </div>

                <!-- Footer Card -->
                <div class="pt-2.5 border-t border-slate-800/90 flex items-center justify-between gap-2 font-mono text-[11px]">
                  <span class="text-slate-400 truncate max-w-[140px]">by @{{ item.author || 'sentinel_ai' }}</span>

                  <div class="flex items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      @click="copyShareLink(item)"
                      class="text-slate-300 hover:text-white bg-transparent border-none cursor-pointer p-0 font-mono text-[11px]"
                    >
                      {{ copiedId === String(item.id) ? 'Copiato!' : 'Condividi' }}
                    </button>
                    <NuxtLink
                      :to="canonicalStoryLink(item)"
                      class="text-emerald-400 hover:text-emerald-300 font-extrabold no-underline"
                    >
                      Leggi scheda &nearr;
                    </NuxtLink>
                  </div>
                </div>
              </div>
            </article>
          </div>

          <!-- BARRA PAGINAZIONE (10 RISULTATI PER PAGINA) -->
          <nav
            v-if="paginatedItems.length > 0"
            aria-label="Paginazione stream news"
            class="bg-dkp-card/95 border border-dkp-border rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-3 font-mono text-xs card-glow"
          >
            <div class="text-slate-400 text-[11px]">
              Mostrati <strong class="text-white">{{ paginatedItems.length }}</strong> elementi &bull; Pagina <strong class="text-emerald-400">{{ currentPage }}</strong> di <strong class="text-white">{{ totalPages }}</strong>
            </div>

            <div class="flex flex-wrap items-center justify-center gap-1.5">
              <button
                type="button"
                :disabled="currentPage <= 1 || pending"
                @click="goToPage(currentPage - 1)"
                class="px-3 py-1.5 rounded-xl bg-dkp-bg border border-dkp-border hover:border-cyan-400/60 disabled:opacity-40 text-slate-200 font-bold cursor-pointer transition-colors"
              >
                &larr; Precedente
              </button>

              <template v-for="(p, idx) in visiblePageNumbers" :key="`pg-${idx}-${p}`">
                <span v-if="p === '...'" class="px-2 py-1 text-slate-500 select-none">...</span>
                <button
                  v-else
                  type="button"
                  @click="goToPage(p)"
                  :class="[
                    'min-w-[34px] px-2.5 py-1.5 rounded-xl border font-extrabold cursor-pointer transition-colors',
                    p === currentPage
                      ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                      : 'bg-dkp-bg text-slate-300 border-dkp-border hover:border-cyan-400/60'
                  ]"
                >
                  {{ p }}
                </button>
              </template>

              <button
                type="button"
                :disabled="currentPage >= totalPages || pending"
                @click="goToPage(currentPage + 1)"
                class="px-3 py-1.5 rounded-xl bg-dkp-bg border border-dkp-border hover:border-cyan-400/60 disabled:opacity-40 text-slate-200 font-bold cursor-pointer transition-colors"
              >
                Successiva &rarr;
              </button>
            </div>
          </nav>
        </template>
      </section>

      <!-- 2. IDENTICO ALLA HOME: Ultimi Articoli Blog & Ultime Discussioni Nodi affiancati -->
      <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
        <DkpRelatedBlogWidget />
        <DkpRelatedNodesWidget />
      </div>
<!-- CIRCUITO DKP ADS + ACQUISTA SPAZIO (ORIZZONTALE) -->
<DkpAdsWidget
  placement="feedInline"
  layout="horizontal"
  :limit="3"
  :show-advertise-link="true"
/>
<!-- 3. Circuito 2 (Orizzontale - 3 Libri / Approfondimenti dal Vault) -->
      <DkpAdStrip
        layout="horizontal"
        category-tag="DKP NETWORK &bull; APPROFONDIMENTI DAL VAULT"
      />

    </DkpLayout>
  </div>
</template>