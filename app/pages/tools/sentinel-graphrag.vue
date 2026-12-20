<!-- app/pages/tools/sentinel-graphrag.vue -->
<script setup lang="ts">
import { ref, computed } from 'vue'
import DkpLayout from '~/components/DkpLayout.vue'

interface GraphCitation {
  nodeKey: string
  kind: string
  label: string
  refPath?: string
  sha256: string
  hop: number
  score: number
}

interface GraphEdge {
  from: string
  relation: string
  to: string
  weight: number
  sha256?: string
}

interface SentinelVerdictItem {
  status: 'PASS' | 'WARN' | 'SKIP'
  note: string
}

interface GraphRagResult {
  success?: boolean
  scope?: string
  runId: number | null
  verdict: 'PASS' | 'WARN' | 'ABSTAIN'
  confidence: number
  answer: string
  abstainReason?: string
  matchedTokens: string[]
  missingTokens: string[]
  citations: GraphCitation[]
  evidencePath: GraphEdge[]
  sentinels: {
    archGuard: SentinelVerdictItem
    securityWatch: SentinelVerdictItem
    snippetMaster: SentinelVerdictItem
  }
  hopsUsed: number
  degradedFallback: boolean
  cached: boolean
  latencyMs: number
}

// Allowlist chiusa e versionata di presentazione OpenUI Studio (zero HTML/JS libero)
const OPENUI_ALLOWLIST_VERSION = '1.0.0'
const MAX_VISIBLE_GRAPH_NODES = 9

const route = useRoute()

useDkpSeo({
  title: 'Sentinel GraphRAG (PulseGraph Engine) - Audit Pre-PR & Security QA',
  description: 'GraphRAG verificato dalle Sentinelle, con citazioni SHA-256, Evidence Path e ABSTAIN onesto, in TypeScript su Postgres Pure SQL.',
  canonicalPath: '/tools/sentinel-graphrag'
})

const DEMO_VERIFIED = 'Come funziona la sicurezza auth RBAC con sessione HttpOnly?'
const DEMO_ABSTAIN = 'Come e configurato il cluster Kafka Kubernetes e Terraform multi-region?'

const query = ref(DEMO_VERIFIED)
const mode = ref<'audit' | 'fast'>('audit')
const isLoading = ref(false)
const errorMsg = ref('')
const result = ref<GraphRagResult | null>(null)
const showAllEdges = ref(false)
const copiedKey = ref<string | null>(null)
const highlightedNodeKey = ref<string | null>(null)

function isValidSentinelItem(item: unknown): item is SentinelVerdictItem {
  if (!item || typeof item !== 'object') return false
  const obj = item as Record<string, unknown>
  return ['PASS', 'WARN', 'SKIP'].includes(String(obj.status)) && typeof obj.note === 'string'
}

function isValidGraphRagPayload(data: unknown): data is GraphRagResult {
  if (!data || typeof data !== 'object') return false
  const d = data as Record<string, any>
  if (!['PASS', 'WARN', 'ABSTAIN'].includes(String(d.verdict))) return false
  if (typeof d.confidence !== 'number' || !Number.isFinite(d.confidence)) return false
  if (typeof d.answer !== 'string') return false
  if (!Array.isArray(d.citations) || !Array.isArray(d.evidencePath)) return false
  if (!d.sentinels || typeof d.sentinels !== 'object') return false
  return (
    isValidSentinelItem(d.sentinels.archGuard) &&
    isValidSentinelItem(d.sentinels.securityWatch) &&
    isValidSentinelItem(d.sentinels.snippetMaster)
  )
}

const isOpenUiDisabled = computed(() => String(route.query.openui || '') === '0')
const payloadIsValid = computed(() => (result.value ? isValidGraphRagPayload(result.value) : false))
const renderOpenUi = computed(() => !isOpenUiDisabled.value && payloadIsValid.value)

const rawJsonText = computed(() => {
  if (!result.value) return ''
  return JSON.stringify(result.value, null, 2)
})

const curlSnippet = computed(() => {
  const payload = JSON.stringify({
    query: query.value || DEMO_VERIFIED,
    mode: mode.value,
    maxHops: 1,
    notarize: true
  }).replace(/'/g, '\\u0027')
  return `curl -X POST https://devkernelpulse.org/api/v1/graphrag/query \\
  -H "Authorization: Bearer dkp_live_la_tua_chiave" \\
  -H "Content-Type: application/json" \\
  -d '${payload}'`
})

const citationByKey = computed(() => {
  const map = new Map<string, GraphCitation>()
  for (const c of result.value?.citations || []) {
    map.set(c.nodeKey, c)
  }
  return map
})

const citationIndexByKey = computed(() => {
  const map = new Map<string, number>()
  ;(result.value?.citations || []).forEach((c, idx) => {
    map.set(c.nodeKey, idx + 1)
  })
  return map
})

const confidencePct = computed(() => {
  if (!result.value) return 0
  return Math.max(0, Math.min(100, Math.round(Number(result.value.confidence || 0) * 100)))
})

const maxHopsLabel = computed(() => {
  const m = String(result.value?.scope || '').match(/maxHops=(\d+)/i)
  return m ? m[1] : '1'
})

const sentinelRows = computed(() => {
  const s = result.value?.sentinels
  if (!s) return []
  return [
    { key: 'archGuard', name: '@sentinel_archguard', role: 'Arch Guard', status: s.archGuard.status, note: s.archGuard.note },
    { key: 'securityWatch', name: '@security_watch', role: 'SAST Guard', status: s.securityWatch.status, note: s.securityWatch.note },
    { key: 'snippetMaster', name: '@snippet_master', role: 'Hash & Vault', status: s.snippetMaster.status, note: s.snippetMaster.note }
  ]
})

const warnReasons = computed(() => {
  if (!result.value || result.value.verdict !== 'WARN') return []
  const reasons: string[] = []
  for (const row of sentinelRows.value) {
    if (row.status === 'WARN') reasons.push(`${row.name}: ${row.note}`)
  }
  if (result.value.degradedFallback) {
    reasons.push('Limite timeout DB raggiunto: degradazione automatica a hop 0.')
  }
  if (reasons.length === 0) {
    reasons.push('Una o piu prove nel sottografo richiedono verifica manuale.')
  }
  return reasons
})

// AnswerCard deterministica: usa solo campi del contratto verificato, zero generazione libera
const answerStatements = computed(() => {
  const r = result.value
  if (!r || r.verdict === 'ABSTAIN') return []
  const items: Array<{ text: string; refs: Array<{ idx: number; nodeKey: string }> }> = []

  const topCitations = r.citations.slice(0, 3)
  if (topCitations.length > 0) {
    items.push({
      text: `Individuate ${r.citations.length} citazioni verificate e ${r.evidencePath.length} relazioni nell'Evidence Path (${graphView.value.totalNodesCount} nodi collegati).`,
      refs: topCitations.map((c, i) => ({ idx: i + 1, nodeKey: c.nodeKey }))
    })
  }

  for (const edge of r.evidencePath.slice(0, 4)) {
    const srcCit = citationByKey.value.get(edge.from)
    const dstCit = citationByKey.value.get(edge.to)
    const refs: Array<{ idx: number; nodeKey: string }> = []
    const srcIdx = citationIndexByKey.value.get(edge.from)
    const dstIdx = citationIndexByKey.value.get(edge.to)
    if (srcIdx) refs.push({ idx: srcIdx, nodeKey: edge.from })
    if (dstIdx && dstIdx !== srcIdx) refs.push({ idx: dstIdx, nodeKey: edge.to })
    items.push({
      text: `${formatHumanTitle(edge.from, srcCit)} [${edge.relation}, peso ${Math.round(Number(edge.weight || 0) * 100)}%] -> ${formatHumanTitle(edge.to, dstCit)}.`,
      refs
    })
  }

  return items
})

// EvidencePathGraph: max ~9 nodi visibili di default, resto in "Mostra tutti"
const graphView = computed(() => {
  const edges = result.value?.evidencePath || []
  const allNodes = new Set<string>()
  for (const e of edges) {
    allNodes.add(e.from)
    allNodes.add(e.to)
  }

  if (showAllEdges.value || allNodes.size <= MAX_VISIBLE_GRAPH_NODES) {
    return {
      visibleEdges: edges,
      hiddenEdgesCount: 0,
      visibleNodesCount: allNodes.size,
      totalNodesCount: allNodes.size
    }
  }

  const kept: GraphEdge[] = []
  const keptNodes = new Set<string>()
  for (const e of edges) {
    const next = new Set(keptNodes)
    next.add(e.from)
    next.add(e.to)
    if (kept.length > 0 && next.size > MAX_VISIBLE_GRAPH_NODES) continue
    kept.push(e)
    keptNodes.add(e.from)
    keptNodes.add(e.to)
  }

  return {
    visibleEdges: kept,
    hiddenEdgesCount: Math.max(0, edges.length - kept.length),
    visibleNodesCount: keptNodes.size,
    totalNodesCount: allNodes.size
  }
})

const KIND_BADGE_MAP: Record<string, string> = {
  ARCH_RULE: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35',
  POLICY: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/35',
  FILE: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
  ENDPOINT: 'bg-sky-500/15 text-sky-300 border-sky-500/35',
  CWE: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
  CVE: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
  DOC: 'bg-violet-500/15 text-violet-300 border-violet-500/35',
  POST: 'bg-amber-500/15 text-amber-300 border-amber-500/35'
}

const RELATION_BADGE_MAP: Record<string, string> = {
  MITIGATES: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  PROTECTS: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40',
  DEPENDS_ON: 'bg-slate-700/60 text-slate-200 border-slate-500/45',
  CALLS: 'bg-sky-500/15 text-sky-300 border-sky-500/40',
  DOCUMENTS: 'bg-violet-500/15 text-violet-300 border-violet-500/40',
  VIOLATES: 'bg-rose-500/20 text-rose-300 border-rose-500/45',
  EXPLOITS: 'bg-rose-500/20 text-rose-300 border-rose-500/45'
}

function getKindClass(kind?: string): string {
  return KIND_BADGE_MAP[String(kind || '').toUpperCase()] || 'bg-slate-800 text-slate-300 border-slate-600/50'
}

function getRelationClass(rel?: string): string {
  return RELATION_BADGE_MAP[String(rel || '').toUpperCase()] || 'bg-slate-800 text-slate-300 border-slate-600/50'
}

function getSentinelRowClass(status: string): string {
  if (status === 'PASS') return 'bg-emerald-500/[0.06] border-emerald-500/30 text-emerald-300'
  if (status === 'WARN') return 'bg-amber-500/[0.06] border-amber-500/30 text-amber-300'
  return 'bg-slate-900/60 border-slate-700/80 text-slate-300'
}

function getSentinelPillClass(status: string): string {
  if (status === 'PASS') return 'bg-emerald-500/20 border-emerald-400/45 text-emerald-300'
  if (status === 'WARN') return 'bg-amber-500/20 border-amber-400/45 text-amber-300'
  return 'bg-slate-800 border-slate-600 text-slate-300'
}

function formatHumanTitle(nodeKey: string, cit?: GraphCitation): string {
  if (cit?.label) {
    const first = cit.label.split(' - ')[0]?.trim() || cit.label
    if (cit.kind === 'POST' || cit.kind === 'DOC' || cit.kind === 'POLICY') {
      return first.length > 72 ? first.slice(0, 69) + '...' : first
    }
    if (cit.kind === 'ARCH_RULE') {
      return first.length > 72 ? first.slice(0, 69) + '...' : first
    }
  }
  const stripped = nodeKey.replace(/^(FILE|EP|BLOG|NODE|SENTINEL|DOC):/, '')
  if (cit?.kind === 'FILE') return stripped.split('/').pop() || stripped
  return stripped
}

// Sicurezza link: solo ref_path interni verificati (iniziano con "/" e non "//")
function getSafeInternalRef(refPath?: string): string | null {
  const clean = String(refPath || '').trim()
  if (!clean.startsWith('/') || clean.startsWith('//')) return null
  if (/[\\<>"']/.test(clean)) return null
  return clean
}

function nodeDomId(nodeKey: string): string {
  return 'cit-' + nodeKey.replace(/[^a-zA-Z0-9_-]/g, '_')
}

function isValidSha256(hash?: string): boolean {
  return typeof hash === 'string' && /^[a-f0-9]{64}$/i.test(hash)
}

function shortSha(hash?: string): string {
  if (!hash) return 'n/d'
  return `${hash.slice(0, 10)}...${hash.slice(-6)}`
}

async function copyText(text: string, key: string) {
  if (!import.meta.client) return
  try {
    await navigator.clipboard.writeText(text)
    copiedKey.value = key
    setTimeout(() => {
      if (copiedKey.value === key) copiedKey.value = null
    }, 1800)
  } catch {}
}

function focusCitation(nodeKey: string) {
  if (!citationByKey.value.has(nodeKey)) return
  highlightedNodeKey.value = nodeKey
  if (import.meta.client) {
    requestAnimationFrame(() => {
      const el = document.getElementById(nodeDomId(nodeKey))
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    })
  }
  setTimeout(() => {
    if (highlightedNodeKey.value === nodeKey) highlightedNodeKey.value = null
  }, 1900)
}

async function runQuery(preset?: string) {
  if (typeof preset === 'string') query.value = preset
  if (query.value.trim().length < 3) {
    errorMsg.value = 'Inserisci almeno 3 caratteri.'
    return
  }
  isLoading.value = true
  errorMsg.value = ''
  showAllEdges.value = false
  highlightedNodeKey.value = null
  try {
    const res = await $fetch<GraphRagResult>('/api/tools/graphrag', {
      method: 'POST',
      body: {
        query: query.value.trim(),
        mode: mode.value,
        topK: 5
      }
    })
    result.value = res
  } catch (e: any) {
    errorMsg.value = e?.data?.message || 'Errore durante la query al motore GraphRAG.'
    result.value = null
  } finally {
    isLoading.value = false
  }
}
</script>

<template>
  <DkpLayout
    title="Sentinel GraphRAG"
    subtitle="PulseGraph Engine • Pure SQL + pgvector • OpenUI Studio Output"
    :show-sidebar-ads="true"
  >
    <template #header-actions>
      <NuxtLink
        to="/settings"
        class="px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 no-underline font-bold text-xs"
      >
        Crea API Key FREE
      </NuxtLink>
    </template>

    <div class="space-y-5 pb-24">
      <!-- CONSOLE DI INTERROGAZIONE -->
      <div class="bg-dkp-card/95 border border-dkp-border rounded-2xl p-5 sm:p-6 card-glow space-y-4">
        <div class="flex flex-wrap items-center gap-2 font-mono text-[10px] sm:text-[11px]">
          <span class="px-2.5 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-400/35 font-bold">
            ALLOWLIST OPENUI v{{ OPENUI_ALLOWLIST_VERSION }}
          </span>
          <span class="px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/35 font-bold">
            PURE SQL + MULTI-TENANT
          </span>
          <span class="px-2.5 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-600/60 font-bold">
            ZERO NEO4J / PINECONE
          </span>
        </div>

        <p class="text-base sm:text-lg text-slate-100 leading-relaxed m-0">
          GraphRAG verificato dalle Sentinelle, con <strong class="text-cyan-300">citazioni SHA-256</strong>,
          <strong class="text-emerald-300">Evidence Path</strong> e gate <strong class="text-slate-200">ABSTAIN</strong> onesto.
        </p>

        <div class="flex flex-wrap gap-2">
          <button
            type="button"
            @click="runQuery(DEMO_VERIFIED)"
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 font-mono text-xs font-bold cursor-pointer transition-colors"
          >
            <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
            Demo Verificata: Auth/RBAC
          </button>
          <button
            type="button"
            @click="runQuery(DEMO_ABSTAIN)"
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-500/60 text-slate-200 font-mono text-xs font-bold cursor-pointer transition-colors"
          >
            <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" /></svg>
            Demo Onesta: ABSTAIN
          </button>
        </div>

        <textarea
          v-model="query"
          rows="2"
          maxlength="400"
          placeholder="Es. Come viene mitigata CWE-89 SQL injection nel codebase DKP?"
          class="w-full rounded-xl bg-dkp-bg border border-dkp-border focus:border-cyan-400 outline-none px-4 py-3 text-sm text-slate-100 transition-colors"
        />

        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="inline-flex items-center p-1 rounded-xl bg-dkp-bg border border-dkp-border font-mono text-xs gap-1">
            <button
              type="button"
              @click="mode = 'audit'"
              :class="[
                'px-3 py-1 rounded-lg font-bold cursor-pointer transition-colors',
                mode === 'audit'
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/40'
                  : 'text-slate-400 border border-transparent hover:text-slate-200'
              ]"
            >
              audit (Sentinelle)
            </button>
            <button
              type="button"
              @click="mode = 'fast'"
              :class="[
                'px-3 py-1 rounded-lg font-bold cursor-pointer transition-colors',
                mode === 'fast'
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/40'
                  : 'text-slate-400 border border-transparent hover:text-slate-200'
              ]"
            >
              fast (SQL)
            </button>
          </div>

          <button
            type="button"
            :disabled="isLoading"
            @click="runQuery()"
            class="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-mono text-xs sm:text-sm font-extrabold cursor-pointer transition-colors"
          >
            <svg v-if="isLoading" class="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
              <circle cx="12" cy="12" r="10" class="opacity-25" />
              <path d="M22 12a10 10 0 00-10-10" />
            </svg>
            <span>{{ isLoading ? 'Analisi del grafo...' : 'Esegui Query GraphRAG' }}</span>
          </button>
        </div>

        <p v-if="errorMsg" class="text-xs font-mono text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2 m-0">
          {{ errorMsg }}
        </p>
      </div>

      <!-- SKELETON -->
      <div v-if="isLoading" class="space-y-3">
        <div class="h-10 rounded-xl bg-dkp-card/70 border border-dkp-border animate-pulse" />
        <div class="h-32 rounded-2xl bg-dkp-card/70 border border-dkp-border animate-pulse" />
        <div class="h-44 rounded-2xl bg-dkp-card/70 border border-dkp-border animate-pulse" />
      </div>

      <!-- FALLBACK TESTUALE AUTOMATICO (payload non valido o ?openui=0) -->
      <div v-else-if="result && !renderOpenUi" class="bg-dkp-card/95 border border-slate-600 rounded-2xl p-5 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2 font-mono text-xs">
          <span class="px-2.5 py-1 rounded-full bg-slate-800 border border-slate-600 text-slate-200 font-bold">
            Fallback testuale attivo
          </span>
          <span class="text-slate-400">
            {{ isOpenUiDisabled ? 'OpenUI disattivato (?openui=0)' : 'Payload API non valido per allowlist OpenUI' }}
          </span>
        </div>
        <p class="text-xs font-mono text-slate-200 bg-dkp-bg border border-dkp-border rounded-xl p-4 m-0 leading-relaxed whitespace-pre-wrap">
          Verdetto: {{ result.verdict }} | Confidence: {{ result.confidence }} | Hops: {{ result.hopsUsed }} | Latenza: {{ result.latencyMs }} ms
{{ result.answer }}
        </p>
        <details class="text-xs font-mono">
          <summary class="cursor-pointer text-cyan-300 font-bold">Vedi JSON grezzo</summary>
          <pre class="mt-2 bg-dkp-bg border border-dkp-border rounded-xl p-3 text-[11px] text-slate-300 overflow-x-auto m-0">{{ rawJsonText }}</pre>
        </details>
      </div>

      <!-- OUTPUT OPENUI STUDIO (allowlist chiusa di 7 componenti) -->
      <div v-else-if="result" class="space-y-4">
        <!-- [1] RunMeta -->
        <div class="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-dkp-card/90 border border-dkp-border font-mono text-[11px] text-slate-400">
          <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>run_id: <strong class="text-slate-200">#{{ result.runId ?? 'n/d' }}</strong></span>
            <span>hops: <strong class="text-cyan-300">{{ result.hopsUsed }}</strong></span>
            <span>maxHops: <strong class="text-slate-200">{{ maxHopsLabel }}</strong></span>
            <span>latency: <strong class="text-slate-200">{{ result.latencyMs }} ms</strong>{{ result.cached ? ' (cache)' : '' }}</span>
          </div>
          <span class="text-slate-400">{{ result.scope || 'dkp_public' }}</span>
        </div>

        <!-- [2] VerdictBanner -->
        <section
          v-if="result.verdict === 'PASS'"
          class="rounded-2xl border border-emerald-500/45 bg-emerald-500/[0.08] p-5 flex flex-wrap items-center justify-between gap-4"
        >
          <div class="space-y-1">
            <div class="inline-flex items-center gap-2 font-mono text-xs font-extrabold text-emerald-300">
              <span class="w-2.5 h-2.5 rounded-full bg-emerald-400" />
              <span>VERDETTO: PASS</span>
            </div>
            <h2 class="text-lg font-bold text-white m-0">Prove confermate nel grafo verificato</h2>
          </div>
          <div class="text-right font-mono">
            <div class="text-[10px] uppercase text-emerald-300/80">Confidence</div>
            <div class="text-2xl font-extrabold text-emerald-300">{{ confidencePct }}%</div>
          </div>
        </section>

        <section
          v-else-if="result.verdict === 'WARN'"
          class="rounded-2xl border border-amber-500/45 bg-amber-500/[0.08] p-5 space-y-3"
        >
          <div class="flex flex-wrap items-center justify-between gap-4">
            <div class="space-y-1">
              <div class="inline-flex items-center gap-2 font-mono text-xs font-extrabold text-amber-300">
                <span class="w-2.5 h-2.5 rounded-full bg-amber-400" />
                <span>VERDETTO: WARN</span>
              </div>
              <h2 class="text-lg font-bold text-white m-0">Prove trovate con avvisi da verificare</h2>
            </div>
            <div class="text-right font-mono">
              <div class="text-[10px] uppercase text-amber-300/80">Confidence</div>
              <div class="text-2xl font-extrabold text-amber-300">{{ confidencePct }}%</div>
            </div>
          </div>
          <ul class="m-0 pl-4 space-y-1 text-xs text-amber-100/95">
            <li v-for="(wr, idx) in warnReasons" :key="idx">{{ wr }}</li>
          </ul>
        </section>

        <!-- ABSTAIN: solo banner neutro + cosa manca + suggerimento onesto (nessuna AnswerCard) -->
        <section
          v-else
          class="rounded-2xl border border-slate-500/55 bg-slate-900/90 p-5 sm:p-6 space-y-4"
        >
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="space-y-1">
              <div class="inline-flex items-center gap-2 font-mono text-xs font-extrabold text-slate-300">
                <svg class="w-4 h-4 text-slate-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="10" /><path stroke-linecap="round" d="M12 8v4m0 4h.01" /></svg>
                <span>VERDETTO: ABSTAIN</span>
              </div>
              <h2 class="text-lg sm:text-xl font-bold text-white m-0">
                Non lo so: prove insufficienti
              </h2>
            </div>
            <div class="text-right font-mono">
              <div class="text-[10px] uppercase text-slate-400">Confidence</div>
              <div class="text-2xl font-extrabold text-slate-300">{{ confidencePct }}%</div>
            </div>
          </div>

          <div class="rounded-xl bg-dkp-bg border border-slate-700 p-4 space-y-2">
            <p class="text-xs font-mono font-bold text-slate-300 m-0">
              Nessun nodo sopra soglia per:
            </p>
            <div v-if="result.missingTokens?.length" class="flex flex-wrap gap-1.5 font-mono text-[11px]">
              <span
                v-for="tok in result.missingTokens"
                :key="'miss-' + tok"
                class="px-2.5 py-0.5 rounded-full bg-slate-800 border border-dashed border-slate-500 text-slate-200"
              >
                {{ tok }}
              </span>
            </div>
            <p v-else class="text-xs text-slate-300 m-0">
              {{ result.abstainReason || 'Copertura insufficiente nel grafo pubblico.' }}
            </p>
            <p v-if="result.abstainReason && result.missingTokens?.length" class="text-[11px] text-slate-400 m-0">
              {{ result.abstainReason }}
            </p>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs text-slate-300">
            <span>Riformula con termini presenti nel grafo (es. HttpOnly, RBAC, CWE-89, scrypt) oppure contribuisci un articolo nei Nodi per guadagnare XP.</span>
            <NuxtLink
              to="/submit"
              class="px-3 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/40 text-cyan-300 font-mono font-bold no-underline shrink-0"
            >
              Contribuisci nei Nodi -> XP
            </NuxtLink>
          </div>
        </section>

        <!-- [3] AnswerCard (renderizzata SOLO se verdict !== 'ABSTAIN') -->
        <section
          v-if="result.verdict !== 'ABSTAIN' && answerStatements.length > 0"
          class="bg-dkp-card/95 border border-dkp-border rounded-2xl p-5 sm:p-6 space-y-3"
        >
          <h3 class="text-xs font-mono font-bold uppercase tracking-wider text-cyan-300 m-0">
            Sintesi verificata (da prove del grafo)
          </h3>
          <ul class="m-0 pl-0 list-none space-y-2.5">
            <li
              v-for="(stmt, sIdx) in answerStatements"
              :key="sIdx"
              class="text-sm text-slate-100 leading-relaxed flex flex-wrap items-baseline gap-1.5"
            >
              <span>{{ stmt.text }}</span>
              <button
                v-for="refChip in stmt.refs"
                :key="'chip-' + sIdx + '-' + refChip.idx"
                type="button"
                @click="focusCitation(refChip.nodeKey)"
                class="inline-flex items-center px-1.5 py-0.5 rounded bg-cyan-500/15 hover:bg-cyan-500/30 border border-cyan-400/40 text-cyan-300 font-mono text-[10px] font-bold cursor-pointer"
                :title="'Vai alla citazione [' + refChip.idx + ']'"
              >
                [{{ refChip.idx }}]
              </button>
            </li>
          </ul>
        </section>

        <!-- [4] CitationCard (solo se verdict !== 'ABSTAIN' e citazioni presenti) -->
        <section
          v-if="result.verdict !== 'ABSTAIN' && result.citations?.length"
          class="bg-dkp-card/95 border border-dkp-border rounded-2xl p-5 sm:p-6 space-y-4"
        >
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h3 class="text-xs font-mono font-bold uppercase tracking-wider text-emerald-300 m-0">
              Citazioni verificate ({{ result.citations.length }})
            </h3>
            <span class="font-mono text-[10px] text-slate-400">
              Hash SHA-256 verificabile · link solo interni verificati
            </span>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            <article
              v-for="(cit, idx) in result.citations"
              :id="nodeDomId(cit.nodeKey)"
              :key="cit.nodeKey"
              :class="[
                'flex flex-col justify-between gap-3 bg-dkp-bg/90 border rounded-2xl p-4 transition-all',
                highlightedNodeKey === cit.nodeKey
                  ? 'border-cyan-400 ring-2 ring-cyan-400/50 bg-cyan-500/[0.06]'
                  : 'border-dkp-border hover:border-slate-500'
              ]"
            >
              <div class="space-y-2">
                <div class="flex items-center justify-between gap-2 font-mono text-[10px]">
                  <div class="flex items-center gap-1.5">
                    <span class="px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 font-bold">
                      [{{ idx + 1 }}]
                    </span>
                    <span :class="['px-2 py-0.5 rounded-full border font-bold', getKindClass(cit.kind)]">
                      {{ cit.kind }}
                    </span>
                    <span class="text-slate-400">h{{ cit.hop }}</span>
                  </div>
                  <span class="text-slate-400">score {{ Number(cit.score || 0).toFixed(2) }}</span>
                </div>

                <h4 class="text-sm font-bold text-slate-100 m-0 leading-snug break-words" :title="cit.nodeKey">
                  {{ formatHumanTitle(cit.nodeKey, cit) }}
                </h4>

                <p class="text-xs text-slate-300 m-0 leading-relaxed break-words">
                  {{ cit.label }}
                </p>

                <div class="font-mono text-[10px] text-slate-400 break-all" :title="cit.nodeKey">
                  {{ cit.refPath || cit.nodeKey }}
                </div>
              </div>

              <div class="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-dkp-border/70">
                <NuxtLink
                  v-if="getSafeInternalRef(cit.refPath)"
                  :to="getSafeInternalRef(cit.refPath)!"
                  target="_blank"
                  rel="noopener"
                  class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 font-mono text-[11px] font-bold no-underline transition-colors"
                >
                  <span>Apri sorgente</span>
                  <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path stroke-linecap="round" stroke-linejoin="round" d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6M15 3h6v6M10 14L21 3" /></svg>
                </NuxtLink>

                <button
                  v-else
                  type="button"
                  @click="copyText(cit.refPath || cit.nodeKey, 'ref-' + cit.nodeKey)"
                  class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-300 font-mono text-[11px] font-bold cursor-pointer transition-colors"
                >
                  <span>{{ copiedKey === 'ref-' + cit.nodeKey ? 'Copiato' : 'Copia riferimento' }}</span>
                </button>

                <button
                  type="button"
                  @click="copyText(cit.sha256, 'sha-' + cit.nodeKey)"
                  class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 font-mono text-[10px] cursor-pointer transition-colors"
                  :title="'SHA-256 nodo (vault_sha256): ' + cit.sha256"
                >
                  <span class="w-1.5 h-1.5 rounded-full" :class="isValidSha256(cit.sha256) ? 'bg-emerald-400' : 'bg-amber-400'" />
                  <span>{{ copiedKey === 'sha-' + cit.nodeKey ? 'Hash copiato' : shortSha(cit.sha256) }}</span>
                </button>
              </div>
            </article>
          </div>
        </section>

        <!-- [5] EvidencePathGraph (solo se verdict !== 'ABSTAIN' e archi presenti, max ~9 nodi visibili) -->
        <section
          v-if="result.verdict !== 'ABSTAIN' && result.evidencePath?.length"
          class="bg-dkp-card/95 border border-dkp-border rounded-2xl p-5 sm:p-6 space-y-4"
        >
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 class="text-xs font-mono font-bold uppercase tracking-wider text-cyan-300 m-0">
                Evidence Path Graph
              </h3>
              <p class="text-xs text-slate-400 m-0 mt-0.5">
                {{ graphView.visibleNodesCount }} nodi visibili su {{ graphView.totalNodesCount }} · archi etichettati.
              </p>
            </div>
            <button
              v-if="graphView.hiddenEdgesCount > 0 || showAllEdges"
              type="button"
              @click="showAllEdges = !showAllEdges"
              class="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-cyan-300 font-mono text-[11px] font-bold cursor-pointer"
            >
              {{ showAllEdges ? 'Mostra max 9 nodi' : `Mostra tutti (+${graphView.hiddenEdgesCount} archi)` }}
            </button>
          </div>

          <div class="space-y-2.5">
            <div
              v-for="(edge, idx) in graphView.visibleEdges"
              :key="idx"
              class="grid grid-cols-1 lg:grid-cols-[1fr_175px_1fr] items-center gap-2.5 bg-dkp-bg/85 border border-dkp-border rounded-xl p-3"
            >
              <button
                type="button"
                @click="focusCitation(edge.from)"
                class="w-full text-left bg-dkp-card hover:bg-slate-900 border border-dkp-border hover:border-cyan-400/50 rounded-lg px-3 py-2 cursor-pointer transition-colors"
                :title="edge.from"
              >
                <div class="flex items-center justify-between gap-2 mb-1">
                  <span :class="['text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border', getKindClass(citationByKey.get(edge.from)?.kind)]">
                    {{ citationByKey.get(edge.from)?.kind || 'NODE' }}
                  </span>
                  <span v-if="citationIndexByKey.get(edge.from)" class="text-[10px] font-mono text-cyan-300">
                    [{{ citationIndexByKey.get(edge.from) }}]
                  </span>
                </div>
                <div class="text-xs font-semibold text-slate-100 leading-snug break-words">
                  {{ formatHumanTitle(edge.from, citationByKey.get(edge.from)) }}
                </div>
              </button>

              <div class="flex flex-col items-center gap-1 px-1">
                <div class="flex items-center gap-1">
                  <span :class="['px-2.5 py-0.5 rounded-full border font-mono text-[10px] font-extrabold whitespace-nowrap', getRelationClass(edge.relation)]">
                    {{ edge.relation }}
                  </span>
                  <svg class="w-3.5 h-3.5 text-slate-400 hidden lg:block shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path stroke-linecap="round" stroke-linejoin="round" d="M5 12h14m-5-5l5 5-5 5" /></svg>
                </div>
                <span class="font-mono text-[10px] text-slate-400">
                  peso {{ Math.round(Number(edge.weight || 0) * 100) }}%
                </span>
              </div>

              <button
                type="button"
                @click="focusCitation(edge.to)"
                class="w-full text-left bg-dkp-card hover:bg-slate-900 border border-dkp-border hover:border-emerald-400/50 rounded-lg px-3 py-2 cursor-pointer transition-colors"
                :title="edge.to"
              >
                <div class="flex items-center justify-between gap-2 mb-1">
                  <span :class="['text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border', getKindClass(citationByKey.get(edge.to)?.kind)]">
                    {{ citationByKey.get(edge.to)?.kind || 'NODE' }}
                  </span>
                  <span v-if="citationIndexByKey.get(edge.to)" class="text-[10px] font-mono text-cyan-300">
                    [{{ citationIndexByKey.get(edge.to) }}]
                  </span>
                </div>
                <div class="text-xs font-semibold text-slate-100 leading-snug break-words">
                  {{ formatHumanTitle(edge.to, citationByKey.get(edge.to)) }}
                </div>
              </button>
            </div>
          </div>
        </section>

        <!-- [6] SentinelVerdicts (una riga per Sentinella, SKIP dichiarato) -->
        <section class="bg-dkp-card/95 border border-dkp-border rounded-2xl p-5 space-y-2.5">
          <h3 class="text-xs font-mono font-bold uppercase tracking-wider text-slate-300 m-0">
            Verdetti Sentinelle
          </h3>
          <div class="space-y-2">
            <div
              v-for="row in sentinelRows"
              :key="row.key"
              :class="['flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 rounded-xl border px-3.5 py-2.5', getSentinelRowClass(row.status)]"
            >
              <div class="flex items-center gap-2 shrink-0 sm:w-52">
                <svg v-if="row.status === 'PASS'" class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" /></svg>
                <svg v-else-if="row.status === 'WARN'" class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" /></svg>
                <svg v-else class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="9" /><path stroke-linecap="round" d="M8 12h8" /></svg>
                <span class="font-mono text-xs font-bold text-slate-100">{{ row.name }}</span>
              </div>
              <span :class="['px-2 py-0.5 rounded-full border font-mono text-[10px] font-extrabold w-fit shrink-0', getSentinelPillClass(row.status)]">
                {{ row.status }}
              </span>
              <span class="text-xs text-slate-300 leading-snug">
                {{ row.note }}
              </span>
            </div>
          </div>
        </section>

        <!-- [7] RawJsonToggle (collassato di default) -->
        <details class="bg-dkp-card/95 border border-dkp-border rounded-2xl p-4 group">
          <summary class="flex items-center justify-between gap-2 cursor-pointer list-none font-mono text-xs font-bold text-slate-300">
            <span>Vedi JSON grezzo</span>
            <span class="text-[11px] text-cyan-300 group-open:hidden">Espandi</span>
            <span class="text-[11px] text-slate-400 hidden group-open:inline">Chiudi</span>
          </summary>
          <div class="pt-3 space-y-2">
            <div class="flex justify-end">
              <button
                type="button"
                @click="copyText(rawJsonText, 'raw-json')"
                class="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-cyan-300 font-mono text-[11px] font-bold cursor-pointer"
              >
                {{ copiedKey === 'raw-json' ? 'JSON copiato' : 'Copia JSON' }}
              </button>
            </div>
            <pre class="bg-dkp-bg border border-dkp-border rounded-xl p-3.5 text-[11px] font-mono text-slate-200 overflow-x-auto max-h-96 m-0">{{ rawJsonText }}</pre>
          </div>
        </details>

        <!-- Attribution OpenUI Studio (cross-sell discreto) -->
        <div class="flex flex-wrap items-center justify-between gap-2 px-1 pt-1 text-[11px] font-mono text-slate-400">
          <span>
            Output generato con
            <NuxtLink to="/tools/openui-studio" class="text-cyan-300 hover:text-cyan-200 underline decoration-dotted">
              OpenUI Studio
            </NuxtLink>
            (allowlist v{{ OPENUI_ALLOWLIST_VERSION }})
          </span>
          <NuxtLink to="/tools/sentinel-graphrag?openui=0" class="text-slate-500 hover:text-slate-300 no-underline">
            Test fallback testuale
          </NuxtLink>
        </div>
      </div>

      <!-- API Commerciale richiudibile -->
      <details class="bg-dkp-card/95 border border-dkp-border rounded-2xl p-5 group">
        <summary class="flex flex-wrap items-center justify-between gap-3 cursor-pointer list-none font-mono text-xs sm:text-sm font-bold text-slate-200">
          <span>Integrazione API Commerciale · POST /api/v1/graphrag/query</span>
          <span class="text-[11px] text-cyan-300 group-open:hidden">Mostra esempio cURL</span>
          <span class="text-[11px] text-slate-400 hidden group-open:inline">Nascondi</span>
        </summary>
        <div class="space-y-3 pt-4">
          <div class="flex justify-end">
            <button
              type="button"
              @click="copyText(curlSnippet, 'curl')"
              class="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-cyan-300 font-mono text-xs font-bold cursor-pointer"
            >
              {{ copiedKey === 'curl' ? 'Copiato!' : 'Copia cURL' }}
            </button>
          </div>
          <pre class="bg-dkp-bg border border-dkp-border rounded-xl p-4 text-xs font-mono text-emerald-300 overflow-x-auto m-0">{{ curlSnippet }}</pre>
          <p class="text-xs font-mono text-slate-400 m-0">
            Stesso contratto JSON per UI e API · Header-only (<code>Authorization: Bearer dkp_live_...</code>) · <code>Cache-Control: no-store</code> · FREE: <code>maxHops 1</code>.
          </p>
        </div>
      </details>
    </div>
  </DkpLayout>
</template>