<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'

const props = withDefaults(
  defineProps<{
    layout?: 'horizontal' | 'vertical'
    categoryTag?: string
    topic?: string
    tags?: string[]
    placement?: 'nodeTalks' | 'blogSidebar' | 'feedInline' | 'docs' | 'global'
  }>(),
  {
    layout: 'horizontal',
    categoryTag: 'BIBLIOGRAFIA TECNICA • LETTURE CONSIGLIATE',
    topic: '',
    tags: () => [],
    placement: 'global'
  }
)

interface BibliographyItem {
  id: string | number
  title: string
  snippet: string
  url: string
  tag: string
  sourceLabel: string
  accent: 'amber' | 'emerald' | 'cyan'
  isAmazon: boolean
  isBook: boolean
  isInternal: boolean
}

const auth = typeof useAuthCore === 'function' ? useAuthCore() : null
const isLoggedIn = computed(() =>
  Boolean(auth && auth.user && typeof auth.user === 'object' && 'value' in auth.user && auth.user.value)
)

function stripHtmlTags(input: string): string {
  let result = ''
  let depth = 0
  for (const ch of input) {
    if (ch === '<') {
      depth++
    } else if (ch === '>' && depth > 0) {
      depth--
    } else if (depth === 0) {
      result += ch
    }
  }
  return result.trim()
}

const cleanHeaderTag = computed(() =>
  stripHtmlTags(
    String(props.categoryTag || 'BIBLIOGRAFIA TECNICA • LETTURE CONSIGLIATE')
    .replace(/&bull;|&#8226;/gi, '•')
  )
)

function normalizeBookUrl(rawUrl?: string): string {
  const clean = String(rawUrl || '').trim()
  if (!clean || clean === '#' || /^(javascript|data|vbscript):/i.test(clean)) {
    return '/user/ads'
  }
  if (clean === '/vault' || clean === '/nodes/blockchain-vault') return '/nodes/n/blockchain-vault'
  if (clean === '/api-console') return '/user/dashboard?tab=api'
  return clean
}

function trimSnippetClean(raw: string, maxLen = 132): string {
  const collapsed = String(raw || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\s*,\s*\.\.\.\s*$/g, '')
    .replace(/\.{3,}$/g, '')
    .trim()
  if (!collapsed) return 'Approfondimento tecnico selezionato per questo argomento.'
  if (collapsed.length <= maxLen) return collapsed
  const slice = collapsed.slice(0, maxLen)
  const lastSpace = slice.lastIndexOf(' ')
  const cut = (lastSpace > 45 ? slice.slice(0, lastSpace) : slice).replace(/[,:;.\-–—]+$/g, '').trim()
  return `${cut}…`
}

const fallbackCatalog: BibliographyItem[] = [
  {
    id: 'vault-book-ddd',
    title: 'Domain-Driven Design (Eric Evans)',
    snippet: 'Il testo di riferimento su Ubiquitous Language, Bounded Context, Aggregati e modellazione di domini complessi.',
    url: 'https://www.amazon.it/s?k=Domain-Driven+Design+Eric+Evans',
    tag: 'DDD & ARCHITECTURE',
    sourceLabel: 'Amazon',
    accent: 'emerald',
    isAmazon: true,
    isBook: true,
    isInternal: false
  },
  {
    id: 'vault-book-ddia',
    title: 'Designing Data-Intensive Applications',
    snippet: 'Architetture distribuite, database SQL/NoSQL, replicazione, partitioning e stream processing affidabili.',
    url: 'https://www.amazon.it/s?k=Designing+Data-Intensive+Applications+Kleppmann',
    tag: 'SISTEMI & SQL',
    sourceLabel: 'Amazon',
    accent: 'cyan',
    isAmazon: true,
    isBook: true,
    isInternal: false
  },
  {
    id: 'vault-book-ai',
    title: 'AI Engineering (Chip Huyen)',
    snippet: 'RAG, agenti autonomi, evaluation e architetture LLM pronte per la produzione con attenzione a costi e sicurezza.',
    url: 'https://www.amazon.it/s?k=AI+Engineering+Chip+Huyen',
    tag: 'AI & AGENTS',
    sourceLabel: 'Amazon',
    accent: 'amber',
    isAmazon: true,
    isBook: true,
    isInternal: false
  }
]

const rotateTick = ref(0)
const rotatedExcludeIds = ref<string[]>([])
const stripInstanceId = useId()

const normalizedTagsCsv = computed(() =>
  (props.tags || []).map((t) => String(t || '').trim()).filter(Boolean).join(',')
)

watch(
  () => `${props.topic}|${normalizedTagsCsv.value}`,
  () => {
    rotatedExcludeIds.value = []
    rotateTick.value = 0
    impressionsTracked.value = false
  }
)

const { data: activeRes, pending } = await useFetch<any>('/api/ads/active', {
  key: `dkp-bibliography-${props.layout}-${stripInstanceId}`,
  query: computed(() => ({
    placement: props.placement || 'global',
    topic: props.topic || '',
    tags: normalizedTagsCsv.value,
    limit: 3,
    exclude: rotatedExcludeIds.value.join(','),
    r: rotateTick.value
  })),
  server: false,
  lazy: true,
  default: () => ({ ok: true, ads: [], meta: null })
})

const detectedTopicLabel = computed<string | null>(() => {
  const m = activeRes.value?.meta
  if (!m || m.usedFallback || !m.matchedCount || !m.detectedTopic) return null
  return String(m.detectedTopic)
})

const ads = computed<BibliographyItem[]>(() => {
  const accents: Array<'emerald' | 'cyan' | 'amber'> = ['emerald', 'cyan', 'amber']
  const rows = Array.isArray(activeRes.value?.ads) ? activeRes.value.ads : []

  const mapped: BibliographyItem[] = rows.slice(0, 3).map((row: any, idx: number): BibliographyItem => {
    const url = normalizeBookUrl(row.url || row.targetUrl)
    const isInternal = url.startsWith('/')
    const isAmazon = Boolean(row.isAmazon) || /(?:amazon\.|amzn\.|link\.amazon)/i.test(url)
    const isBook = Boolean(row.isBook) || isAmazon
    const rawTag = String(row.topicLabel || row.tag || (isBook ? 'LETTURA TECNICA' : 'RISORSA PARTNER')).toUpperCase()
    const tag = rawTag === 'LIBRI AMAZON' ? (isBook ? 'LETTURA TECNICA' : 'RISORSA') : rawTag
    return {
      id: row.id ?? ('db-book-' + idx),
      title: String(row.title || 'Libro Tecnico Consigliato'),
      snippet: trimSnippetClean(row.snippet || row.cleanSnippet || row.tagline || ''),
      url,
      tag,
      sourceLabel: String(row.sourceLabel || (isInternal ? 'DKP' : isAmazon ? 'Amazon' : 'Partner')),
      accent: accents[idx % accents.length],
      isAmazon,
      isBook,
      isInternal
    }
  })

  if (mapped.length >= 3) return mapped
  const usedIds = new Set(mapped.map((m) => String(m.id)))
  for (const fb of fallbackCatalog) {
    if (mapped.length >= 3) break
    if (!usedIds.has(String(fb.id))) {
      mapped.push({ ...fb, accent: accents[mapped.length % accents.length] })
    }
  }
  return mapped
})

const hasAmazonLinks = computed(() => ads.value.some((a) => a.isAmazon))

function getCardAccent(accent: BibliographyItem['accent']) {
  if (accent === 'cyan') {
    return {
      border: 'border-cyan-500/25 hover:border-cyan-400/55',
      badge: 'bg-cyan-500/10 text-cyan-300 border-cyan-500/30',
      cta: 'text-cyan-300 hover:text-white'
    }
  }
  if (accent === 'amber') {
    return {
      border: 'border-amber-500/25 hover:border-amber-400/55',
      badge: 'bg-amber-500/10 text-amber-300 border-amber-500/30',
      cta: 'text-amber-300 hover:text-white'
    }
  }
  return {
    border: 'border-emerald-500/25 hover:border-emerald-400/55',
    badge: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30',
    cta: 'text-emerald-300 hover:text-white'
  }
}

function sendTrack(id: string | number, type: 'impression' | 'click') {
  const sid = String(id || '')
  if (!sid || sid.startsWith('vault-book-') || sid.startsWith('house-')) return
  const payload = JSON.stringify({ campaignId: id, type, actionType: type })
  if (import.meta.client && navigator.sendBeacon) {
    navigator.sendBeacon('/api/ads/track', new Blob([payload], { type: 'application/json' }))
  } else {
    $fetch('/api/ads/track', { method: 'POST', body: { campaignId: id, type, actionType: type } }).catch(() => null)
  }
}

function handleAdClick(id: string | number) {
  sendTrack(id, 'click')
}

function handleRotate() {
  const currentIds = ads.value
    .map((a) => String(a.id))
    .filter((id) => id && !id.startsWith('vault-book-'))
  const merged = [...rotatedExcludeIds.value, ...currentIds].slice(-18)
  rotatedExcludeIds.value = Array.from(new Set(merged))
  impressionsTracked.value = false
  rotateTick.value++
}

const stripRef = ref<HTMLElement | null>(null)
const isVisible = ref(false)
const impressionsTracked = ref(false)
let observer: IntersectionObserver | null = null

function tryTrackImpressions() {
  if (!isVisible.value || impressionsTracked.value) return
  const realRows = ads.value.filter((a) => !String(a.id).startsWith('vault-book-'))
  if (realRows.length === 0) return
  impressionsTracked.value = true
  realRows.forEach((item) => sendTrack(item.id, 'impression'))
}

watch(ads, () => {
  tryTrackImpressions()
})

onMounted(() => {
  if (!import.meta.client || !stripRef.value || typeof IntersectionObserver === 'undefined') return
  observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        isVisible.value = true
        tryTrackImpressions()
      }
    },
    { threshold: 0.3 }
  )
  observer.observe(stripRef.value)
})

onUnmounted(() => {
  observer?.disconnect()
})
</script>

<template>
  <section
    ref="stripRef"
    aria-label="Bibliografia tecnica e letture consigliate"
    class="w-full rounded-2xl bg-dkp-card/95 border border-dkp-border p-4 sm:p-5 font-sans"
  >
    <div class="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3.5 border-b border-dkp-border/80 font-mono">
      <div class="flex items-center gap-2 min-w-0">
        <span class="w-2 h-2 rounded-full bg-cyan-400 shrink-0"></span>
        <span class="text-[11px] font-bold uppercase tracking-wider text-cyan-300 truncate">
          {{ cleanHeaderTag }}
        </span>
        <span
          v-if="detectedTopicLabel"
          class="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider bg-slate-800/80 text-slate-300 border border-slate-700/80 shrink-0"
        >
          {{ detectedTopicLabel }}
        </span>
      </div>

      <div class="flex items-center gap-2.5 shrink-0">
        <button
          type="button"
          title="Mostra altre letture pertinenti"
          :disabled="pending"
          @click="handleRotate"
          class="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-white bg-transparent border-none cursor-pointer p-0 transition-colors disabled:opacity-50"
        >
          <span>&#8635;</span>
          <span class="hidden sm:inline">Altre</span>
        </button>

        <NuxtLink
          v-if="isLoggedIn"
          to="/user/ads"
          class="px-2.5 py-1 rounded-lg bg-[#050914] hover:bg-slate-900 border border-dkp-border text-slate-300 hover:text-cyan-300 font-mono text-[11px] font-bold no-underline transition-colors"
        >
          I Miei Link
        </NuxtLink>
      </div>
    </div>

    <div
      :class="[
        layout === 'horizontal'
          ? 'grid grid-cols-1 md:grid-cols-3 gap-3.5'
          : 'flex flex-col gap-3'
      ]"
    >
      <article
        v-for="ad in ads"
        :key="ad.id"
        :class="[
          'rounded-xl bg-[#050914]/90 border p-3.5 sm:p-4 transition-all flex flex-col justify-between group',
          getCardAccent(ad.accent).border
        ]"
      >
        <div>
          <div class="flex items-center justify-between gap-2 mb-2.5 font-mono">
            <span
              :class="[
                'text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border truncate',
                getCardAccent(ad.accent).badge
              ]"
            >
              {{ ad.tag }}
            </span>
            <span class="text-[9px] text-slate-400 uppercase font-mono shrink-0">
              {{ ad.sourceLabel }}
            </span>
          </div>

          <h4 class="text-xs sm:text-sm font-bold text-white leading-snug m-0 mb-1.5 group-hover:text-cyan-300 transition-colors">
            {{ ad.title }}
          </h4>

          <p class="text-[11px] sm:text-xs text-slate-400 leading-relaxed m-0 line-clamp-2">
            {{ ad.snippet }}
          </p>
        </div>

        <div class="mt-3 pt-2.5 border-t border-dkp-border/70 font-mono">
          <NuxtLink
            v-if="ad.isInternal"
            :to="ad.url"
            @click="handleAdClick(ad.id)"
            :class="[
              'w-full inline-flex items-center justify-between text-[11px] font-bold no-underline transition-colors',
              getCardAccent(ad.accent).cta
            ]"
          >
            <span>Approfondisci</span>
            <span>&rarr;</span>
          </NuxtLink>

          <a
            v-else
            :href="ad.url"
            target="_blank"
            rel="sponsored noopener noreferrer"
            @click="handleAdClick(ad.id)"
            :class="[
              'w-full inline-flex items-center justify-between text-[11px] font-bold no-underline transition-colors',
              getCardAccent(ad.accent).cta
            ]"
          >
            <span>{{ ad.isBook ? 'Vedi edizione' : 'Apri risorsa' }}</span>
            <span>&nearr;</span>
          </a>
        </div>
      </article>
    </div>

    <p
      v-if="hasAmazonLinks"
      class="mt-3 mb-0 text-[10px] font-mono text-slate-500 text-right leading-snug"
    >
      Selezione editoriale • Link affiliati Amazon senza costi aggiuntivi per te.
    </p>
  </section>
</template>