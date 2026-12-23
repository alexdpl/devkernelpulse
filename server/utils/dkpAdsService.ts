// server/utils/dkpAdsService.ts
import crypto from 'node:crypto'
import { sql } from 'drizzle-orm'

export type AdPlacement = 'nodeTalks' | 'blogSidebar' | 'feedInline' | 'docs' | 'global'
export type AdTier = 'HOUSE' | 'STARTER' | 'PRO_NODE' | 'ECOSYSTEM_TAKEOVER' | 'CLICKS_100'
export type AdBillingModel = 'CLICKS' | 'IMPRESSIONS' | 'HYBRID'

export interface DkpAdCampaign {
  id: string
  title: string
  tagline: string
  badge: string
  categoryTag?: string
  campaignKind?: 'affiliate' | 'sponsored'
  topicLabel?: string
  sourceLabel?: string
  isAmazon?: boolean
  isBook?: boolean
  cleanSnippet?: string
  ctaText: string
  targetUrl: string
  isInternal: boolean
  placement: AdPlacement
  tier: AdTier
  billingModel: AdBillingModel
  accentColor: 'emerald' | 'sky' | 'purple' | 'amber'
  impressionsCount: number
  clicksCount: number
  maxImpressions: number | null
  maxClicks: number | null
  buyerName?: string
  buyerEmail?: string
  status: 'active' | 'paused' | 'exhausted' | 'pending'
  createdAt?: string
}

export interface ContextualServeOptions {
  placement?: AdPlacement
  topic?: string
  tags?: string[]
  limit?: number
  excludeIds?: string[]
  seed?: number | string
  includeAllPlacements?: boolean
  campaignKind?: 'affiliate' | 'sponsored'
}

export interface ContextualServeMeta {
  totalCatalog: number
  matchedCount: number
  detectedTopic: string | null
  usedFallback: boolean
  limit: number
}

interface TopicCluster {
  id: string
  label: string
  accent: DkpAdCampaign['accentColor']
  terms: string[]
}

const TECH_TOPIC_CLUSTERS: TopicCluster[] = [
  {
    id: 'ddd-arch',
    label: 'DDD & ARCHITECTURE',
    accent: 'emerald',
    terms: [
      'ddd', 'domain-driven', 'domain driven', 'bounded context', 'bounded contexts',
      'aggregate', 'aggregates', 'aggregati', 'aggregato', 'value object', 'value objects',
      'ubiquitous language', 'cqrs', 'event storming', 'event sourcing', 'hexagonal',
      'ports and adapters', 'clean architecture', 'onion architecture', 'modular monolith',
      'eric evans', 'evans', 'vaughn vernon', 'vernon', 'martin fowler', 'fowler',
      'robert martin', 'uncle bob', 'vlad khononov', 'khononov', 'strategic design',
      'tactical design', 'software architecture', 'architettura', 'architetture',
      'microservices', 'microservizi', 'monolith', 'monolite', 'solid', 'design patterns',
      'design pattern', 'refactoring', 'legacy code', 'coupling', 'cohesion', 'eda',
      'event-driven', 'event driven', 'enterprise integration', 'saga'
    ]
  },
  {
    id: 'data-sql',
    label: 'SISTEMI & SQL',
    accent: 'sky',
    terms: [
      'sql', 'postgres', 'postgresql', 'neon', 'mysql', 'sqlite', 'database', 'databases',
      'dbms', 'nosql', 'redis', 'mongodb', 'mongo', 'qdrant', 'vector', 'vector db',
      'distributed systems', 'distributed', 'distribuiti', 'replication', 'replicazione',
      'sharding', 'partitioning', 'consensus', 'raft', 'kafka', 'streaming', 'data-intensive',
      'data intensive', 'kleppmann', 'transaction', 'transactions', 'acid', 'indexing',
      'query', 'orm', 'drizzle', 'prisma', 'data engineering', 'clickhouse', 'timeseries'
    ]
  },
  {
    id: 'ai-agents',
    label: 'AI & AGENTS',
    accent: 'amber',
    terms: [
      'ai', 'llm', 'llms', 'rag', 'agent', 'agents', 'agentic', 'agente', 'agenti',
      'openai', 'anthropic', 'claude', 'gemini', 'ollama', 'openrouter', 'prompt',
      'prompt engineering', 'embedding', 'embeddings', 'transformer', 'transformers',
      'machine learning', 'deep learning', 'nlp', 'fine-tuning', 'fine tuning',
      'inference', 'inferenza', 'neural', 'pytorch', 'tensorflow', 'mcp', 'chip huyen',
      'langgraph', 'langchain', 'generative ai', 'genai', 'artificial intelligence'
    ]
  },
  {
    id: 'security',
    label: 'SICUREZZA & AUDIT',
    accent: 'purple',
    terms: [
      'security', 'sicurezza', 'cybersecurity', 'sast', 'dast', 'owasp', 'xss', 'csrf',
      'ssrf', 'sql injection', 'cryptography', 'crittografia', 'sha-256', 'oauth', 'jwt',
      'auth', 'authentication', 'authorization', 'pentest', 'hacking', 'vulnerability',
      'cve', 'zero trust', 'devsecops', 'appsec', 'threat modeling', 'threat', 'malware',
      'forensics', 'firewall', 'encryption', 'tls', 'ssl', 'web security'
    ]
  },
  {
    id: 'typescript-js',
    label: 'TYPESCRIPT & JS',
    accent: 'sky',
    terms: [
      'typescript', 'javascript', 'ecmascript', 'nodejs', 'node.js', 'deno', 'bun',
      'generics', 'type system', 'async', 'promise', 'v8', 'npm', 'pnpm', 'vite',
      'webpack', 'esbuild', 'josh goldberg', 'effective typescript', 'dan vanderkam'
    ]
  },
  {
    id: 'vue-frontend',
    label: 'VUE & FRONTEND',
    accent: 'emerald',
    terms: [
      'vue', 'vuejs', 'vue.js', 'nuxt', 'nuxtjs', 'react', 'nextjs', 'next.js',
      'angular', 'svelte', 'tailwind', 'css', 'html', 'frontend', 'pinia', 'vuex',
      'spa', 'ssr', 'hydration', 'web components', 'accessibility', 'firebase', 'ui', 'ux'
    ]
  },
  {
    id: 'devops-cloud',
    label: 'DEVOPS & CLOUD',
    accent: 'amber',
    terms: [
      'docker', 'kubernetes', 'k8s', 'terraform', 'ansible', 'ci/cd', 'cicd', 'devops',
      'sre', 'site reliability', 'cloud', 'aws', 'gcp', 'azure', 'cloud run', 'linux',
      'kernel', 'bash', 'shell', 'nginx', 'prometheus', 'grafana', 'observability',
      'opentelemetry', 'helm', 'gitops', 'phoenix project', 'containers'
    ]
  },
  {
    id: 'python-data',
    label: 'PYTHON & DATA',
    accent: 'sky',
    terms: [
      'python', 'fastapi', 'django', 'flask', 'pandas', 'numpy', 'scipy', 'jupyter',
      'scikit', 'data science', 'analytics', 'etl', 'airflow', 'spark', 'fluent python',
      'luciano ramalho'
    ]
  },
  {
    id: 'systems-backend',
    label: 'BACKEND & SYSTEMS',
    accent: 'purple',
    terms: [
      'rust', 'golang', 'java', 'spring', 'spring boot', 'kotlin', 'csharp', 'c#',
      '.net', 'dotnet', 'c++', 'cpp', 'elixir', 'erlang', 'concurrency', 'multithreading',
      'memory', 'compiler', 'grpc', 'graphql', 'rest api', 'api design', 'backend', 'go'
    ]
  },
  {
    id: 'testing-quality',
    label: 'CLEAN CODE & TEST',
    accent: 'emerald',
    terms: [
      'testing', 'tdd', 'bdd', 'unit test', 'unit testing', 'e2e', 'playwright',
      'cypress', 'vitest', 'jest', 'clean code', 'code review', 'debugging',
      'performance', 'profiling', 'pragmatic programmer', 'maintainable', 'quality'
    ]
  },
  {
    id: 'algorithms-lead',
    label: 'DESIGN & CARRIERA',
    accent: 'amber',
    terms: [
      'algorithm', 'algorithms', 'algoritmi', 'data structures', 'strutture dati',
      'system design', 'interview', 'leetcode', 'staff engineer', 'tech lead',
      'engineering management', 'agile', 'scrum', 'kanban', 'git', 'github', 'gitlab'
    ]
  }
]

const STOPWORDS = new Set([
  'il', 'lo', 'la', 'i', 'gli', 'le', 'un', 'uno', 'una', 'di', 'del', 'dello', 'della',
  'dei', 'degli', 'delle', 'a', 'ad', 'al', 'allo', 'alla', 'ai', 'agli', 'alle', 'da',
  'dal', 'dalla', 'in', 'nel', 'nella', 'nei', 'negli', 'nelle', 'su', 'sul', 'sulla',
  'con', 'per', 'tra', 'fra', 'come', 'che', 'chi', 'cui', 'non', 'piu', 'senza',
  'guida', 'introduzione', 'parte', 'prima', 'seconda', 'sviluppo', 'codice', 'articolo',
  'post', 'tutorial', 'progetto', 'esempio', 'pratico', 'pratica', 'moderno', 'avanzato',
  'libro', 'libri', 'amazon', 'vault', 'network', 'dkp', 'sponsored', 'hacker', 'news',
  'risorsa', 'risorse', 'consigliata', 'consigliato', 'community', 'devkernelpulse',
  'the', 'and', 'for', 'with', 'from', 'into', 'that', 'this', 'your', 'our', 'are',
  'how', 'what', 'why', 'when', 'where', 'build', 'building', 'create', 'creating',
  'modern', 'scalable', 'complete', 'guide', 'book', 'books', 'learn', 'learning',
  'mastering', 'practical', 'hands', 'scratch', 'ease', 'beginners', 'beginner',
  'advanced', 'essentials', 'edition', 'second', 'third', 'first', 'step', 'steps',
  'software', 'development', 'developer', 'developers', 'engineering', 'application',
  'applications', 'app', 'apps', 'web', 'code', 'system', 'systems', 'using', 'based',
  'design', 'patterns', 'best', 'practices', 'real', 'world', 'production', 'made',
  'easy', 'simple', 'fast', 'new', 'next', 'pro', 'full', 'stack', 'tech', 'tool', 'tools'
])

const LEGACY_ROUTE_REWRITES: Record<string, string> = {
  '/talks': '/nodes',
  '/node-talks': '/nodes',
  '/nodetalks': '/nodes',
  '/vault': '/nodes/n/blockchain-vault',
  '/proof-of-code': '/user/dashboard?tab=vault',
  '/sdk': '/docs/api',
  '/api-docs': '/docs/api',
  '/sentinel': '/docs/ecosystem',
  '/openui': '/playground',
  '/studio': '/playground',
  '/bounty': '/user/dashboard?tab=bounties',
  '/keys': '/user/dashboard?tab=api'
}

export const DKP_HOUSE_CAMPAIGNS: DkpAdCampaign[] = [
  {
    id: 'house-sdk-v1',
    title: '@devkernelpulse/sdk v1.0.0 Stable',
    tagline: 'Integra AI Trinity, notarizzazione SHA-256 (Verifiable Hash-Chained Audit Ledger) e Pulse Sentinel SAST nelle tue app TypeScript/JS con 3 righe di codice.',
    badge: 'OFFICIAL NPM SDK',
    categoryTag: 'SDK',
    ctaText: 'Esplora Docs & Snippet',
    targetUrl: '/docs/api',
    isInternal: true,
    placement: 'global',
    tier: 'HOUSE',
    billingModel: 'IMPRESSIONS',
    accentColor: 'emerald',
    impressionsCount: 0,
    clicksCount: 0,
    maxImpressions: null,
    maxClicks: null,
    status: 'active'
  },
  {
    id: 'house-blockchain-vault',
    title: 'DKP Blockchain Vault© & Ledger Auditor',
    tagline: 'Notarizza thread, articoli e snippet con hash SHA-256 concatenato e Merkle Root verificabile pubblicamente su Pure-SQL.',
    badge: 'HASH-CHAINED SECURITY',
    categoryTag: 'VAULT',
    ctaText: 'Apri Nodo Vault',
    targetUrl: '/nodes/n/blockchain-vault',
    isInternal: true,
    placement: 'global',
    tier: 'HOUSE',
    billingModel: 'IMPRESSIONS',
    accentColor: 'sky',
    impressionsCount: 0,
    clicksCount: 0,
    maxImpressions: null,
    maxClicks: null,
    status: 'active'
  },
  {
    id: 'house-sentinel-sast',
    title: 'Pulse Sentinel SAST • Strict JSON Engine',
    tagline: 'Audit statico del codice e firewall AI alimentato da OpenRouter Structured Outputs (strict: true) con risposta deterministica.',
    badge: 'AI FIREWALL v2.8',
    categoryTag: 'SECURITY',
    ctaText: 'Scopri Architettura',
    targetUrl: '/docs/ecosystem',
    isInternal: true,
    placement: 'global',
    tier: 'HOUSE',
    billingModel: 'IMPRESSIONS',
    accentColor: 'purple',
    impressionsCount: 0,
    clicksCount: 0,
    maxImpressions: null,
    maxClicks: null,
    status: 'active'
  },
  {
    id: 'house-api-console',
    title: 'DKP API Console & Neural Gateway',
    tagline: 'Genera le tue API Keys crittografate (dkp_live_) e accedi ai modelli DKP-Flash, DKP-Coder e DKP-Pro in streaming.',
    badge: 'DEVELOPER CLOUD',
    categoryTag: 'API',
    ctaText: 'Genera API Key',
    targetUrl: '/user/dashboard?tab=api',
    isInternal: true,
    placement: 'global',
    tier: 'HOUSE',
    billingModel: 'IMPRESSIONS',
    accentColor: 'emerald',
    impressionsCount: 0,
    clicksCount: 0,
    maxImpressions: null,
    maxClicks: null,
    status: 'active'
  },
  {
    id: 'house-bounties-pulse',
    title: 'DKP Bounty Hub & $PULSE Rewards',
    tagline: 'Risolvi issue open-source, supera l audit SAST e riscatta ricompense verificabili direttamente dal tuo profilo developer.',
    badge: 'BOUNTY PROGRAM',
    categoryTag: 'BOUNTIES',
    ctaText: 'Vedi Bounty Attivi',
    targetUrl: '/#bounties-home',
    isInternal: true,
    placement: 'global',
    tier: 'HOUSE',
    billingModel: 'IMPRESSIONS',
    accentColor: 'amber',
    impressionsCount: 0,
    clicksCount: 0,
    maxImpressions: null,
    maxClicks: null,
    status: 'active'
  }
]

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

function normalizeTextForMatch(input: string): string {
  return ` ${String(input || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9+#./-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()} `
}

function containsTerm(paddedText: string, term: string): boolean {
  const cleanTerm = term.trim().toLowerCase()
  if (!cleanTerm || cleanTerm.length < 2) return false
  const escaped = cleanTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  // Confine di parola vero (non fa falsi positivi tipo "go" dentro "algoritmo" o "ai" dentro "email")
  const rx = new RegExp(`(^|[\\s,.;:()\\[\\]{}/_-])${escaped}($|[\\s,.;:()\\[\\]{}/_-])`)
  return rx.test(paddedText)
}

function extractTokens(input: string): string[] {
  const norm = normalizeTextForMatch(input)
  const raw = norm.split(/[\s,/]+/).filter(Boolean)
  const seen = new Set<string>()
  const out: string[] = []
  for (const rawTok of raw) {
    const tok = rawTok.replace(/^[._-]+|[._-]+$/g, '')
    if (!tok || tok.length < 2) continue
    if (STOPWORDS.has(tok)) continue
    if (/^\d+$/.test(tok)) continue
    if (tok.length === 2 && !['ai', 'go', 'js', 'ts', 'ui', 'ux', 'qa', 'os', 'db', 'ci', 'cd', 'ml'].includes(tok)) {
      continue
    }
    if (!seen.has(tok)) {
      seen.add(tok)
      out.push(tok)
    }
  }
  return out
}

export function cleanBookSnippet(raw: string, maxLen = 132): string {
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
  const trimmed = (lastSpace > 45 ? slice.slice(0, lastSpace) : slice).replace(/[,:;.\-–—]+$/g, '').trim()
  return `${trimmed}…`
}

function detectClusters(paddedText: string): Array<{ cluster: TopicCluster; hits: number; weight: number }> {
  const matches: Array<{ cluster: TopicCluster; hits: number; weight: number }> = []
  for (const cluster of TECH_TOPIC_CLUSTERS) {
    let hits = 0
    let weight = 0
    for (const term of cluster.terms) {
      if (containsTerm(paddedText, term)) {
        hits++
        // Frasi multi-parola o termini rari valgono di più (es. "bounded context", "domain-driven")
        weight += term.includes(' ') || term.includes('-') ? 3 : term.length <= 3 ? 2.4 : 1.6
      }
    }
    if (hits > 0) {
      matches.push({ cluster, hits, weight })
    }
  }
  matches.sort((a, b) => b.weight - a.weight || b.hits - a.hits)
  return matches
}

export function inferCampaignMeta(item: Pick<DkpAdCampaign, 'title' | 'tagline' | 'categoryTag' | 'badge' | 'targetUrl' | 'ctaText' | 'isInternal' | 'accentColor'>): {
  topicLabel: string
  clusterId: string | null
  accentColor: DkpAdCampaign['accentColor']
  sourceLabel: string
  isAmazon: boolean
  isBook: boolean
  cleanSnippet: string
} {
  const rawMeta = `${item.categoryTag || ''} ${item.badge || ''} ${item.ctaText || ''}`
  const isAmazonUrl = /(?:amazon\.|amzn\.|link\.amazon)/i.test(item.targetUrl || '')
  const mentionsAmazon = /\b(amazon|amzn)\b/i.test(rawMeta)
  const isAmazon = isAmazonUrl || mentionsAmazon
  const isBook = isAmazon || /\b(libri|libro|book|books|manuale|edizione)\b/i.test(rawMeta)

  const titleClusters = detectClusters(normalizeTextForMatch(item.title))
  const fullClusters = titleClusters.length > 0
    ? titleClusters
    : detectClusters(normalizeTextForMatch(`${item.title} ${item.tagline} ${item.categoryTag || ''}`))

  const topCluster = fullClusters[0]?.cluster || null
  const cleanCat = String(item.categoryTag || '').trim().toUpperCase()
  const isGenericTag = !cleanCat || ['LIBRI AMAZON', 'SPONSORED', 'SPONSOR', 'DEV LIBRARY', 'VAULT', 'PARTNER PICK'].includes(cleanCat)

  const topicLabel = topCluster
    ? topCluster.label
    : !isGenericTag
      ? cleanCat.slice(0, 26)
      : isBook
        ? 'LETTURA TECNICA'
        : 'RISORSA PARTNER'

  const sourceLabel = item.isInternal
    ? 'DKP'
    : isAmazon
      ? 'Amazon'
      : 'Partner'

  return {
    topicLabel,
    clusterId: topCluster?.id || null,
    accentColor: topCluster?.accent || item.accentColor || 'emerald',
    sourceLabel,
    isAmazon,
    isBook,
    cleanSnippet: cleanBookSnippet(item.tagline)
  }
}

function deterministicJitter(id: string, seedNum: number): number {
  let h = 2166136261 ^ seedNum
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return ((h >>> 0) % 1000) / 1000
}

export function rankContextualCampaigns(
  pool: DkpAdCampaign[],
  options: { topic?: string; tags?: string[]; limit?: number; excludeIds?: string[]; seed?: number | string } = {}
): { items: DkpAdCampaign[]; meta: ContextualServeMeta } {
  const limit = Math.max(1, Math.min(500, Number(options.limit || 3)))
  const excludeSet = new Set((options.excludeIds || []).map((id) => String(id).trim()).filter(Boolean))
  const seedNum = typeof options.seed === 'number'
    ? options.seed
    : String(options.seed || '').split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0)

  const enriched = pool.map((raw) => {
    const inferred = inferCampaignMeta(raw)
    const item: DkpAdCampaign = {
      ...raw,
      topicLabel: inferred.topicLabel,
      sourceLabel: inferred.sourceLabel,
      isAmazon: inferred.isAmazon,
      isBook: inferred.isBook,
      cleanSnippet: inferred.cleanSnippet,
      accentColor: inferred.accentColor
    }
    const titlePad = normalizeTextForMatch(raw.title)
    const tagPad = normalizeTextForMatch(`${raw.categoryTag || ''} ${raw.badge || ''}`)
    const bodyPad = normalizeTextForMatch(raw.tagline)
    const allPad = `${titlePad} ${tagPad} ${bodyPad}`
    return {
      item,
      clusterId: inferred.clusterId,
      titlePad,
      tagPad,
      bodyPad,
      allPad
    }
  })

  // Escludi solo se restano abbastanza alternative
  const nonExcluded = enriched.filter((e) => !excludeSet.has(e.item.id))
  const activePool = nonExcluded.length >= limit ? nonExcluded : enriched

  const contextRaw = [options.topic || '', ...(options.tags || [])].join(' ').trim()
  const contextPad = normalizeTextForMatch(contextRaw)
  const contextTokens = extractTokens(contextRaw)
  const contextClusters = detectClusters(contextPad)
  const primaryCluster = contextClusters[0]?.cluster || null
  const secondaryCluster = contextClusters[1]?.cluster || null

  const hasContext = contextTokens.length > 0 || Boolean(primaryCluster)

  if (!hasContext) {
    // Senza contesto: diversità fra cluster + rotazione basata su minori impressioni
    const sorted = [...activePool].sort((a, b) => {
      const impDiff = (a.item.impressionsCount || 0) - (b.item.impressionsCount || 0)
      if (Math.abs(impDiff) > 50) return impDiff
      return deterministicJitter(a.item.id, seedNum) - deterministicJitter(b.item.id, seedNum)
    })

    const picked: DkpAdCampaign[] = []
    const usedClusters = new Set<string>()
    const usedTitles = new Set<string>()
    for (const candidate of sorted) {
      if (picked.length >= limit) break
      const tKey = candidate.item.title.toLowerCase().slice(0, 32)
      if (usedTitles.has(tKey)) continue
      if (candidate.clusterId && usedClusters.has(candidate.clusterId) && picked.length < Math.min(limit, 4)) continue
      picked.push(candidate.item)
      usedTitles.add(tKey)
      if (candidate.clusterId) usedClusters.add(candidate.clusterId)
    }
    if (picked.length < limit) {
      const pickedIds = new Set(picked.map((p) => p.id))
      for (const candidate of sorted) {
        if (picked.length >= limit) break
        if (pickedIds.has(candidate.item.id)) continue
        picked.push(candidate.item)
        pickedIds.add(candidate.item.id)
      }
    }

    return {
      items: picked.slice(0, limit),
      meta: {
        totalCatalog: pool.length,
        matchedCount: 0,
        detectedTopic: null,
        usedFallback: true,
        limit
      }
    }
  }

  // Calcolo IDF reale sul catalogo (es. "ddd" raro vale MOLTO più di "typescript" o "modern")
  const N = Math.max(1, enriched.length)
  const termDf = new Map<string, number>()
  const clusterTerms = new Set<string>()
  if (primaryCluster) {
    for (const ct of primaryCluster.terms) clusterTerms.add(ct)
  }
  const allMatchTerms = Array.from(new Set([...contextTokens, ...clusterTerms]))

  for (const term of allMatchTerms) {
    let df = 0
    for (const entry of enriched) {
      if (containsTerm(entry.allPad, term)) df++
    }
    termDf.set(term, df)
  }

  const contextTokenSet = new Set(contextTokens)

  const scored = activePool.map((entry) => {
    let score = 0
    let directHits = 0

    for (const term of allMatchTerms) {
      const inTitle = containsTerm(entry.titlePad, term)
      const inTag = containsTerm(entry.tagPad, term)
      const inBody = containsTerm(entry.bodyPad, term)
      if (!inTitle && !inTag && !inBody) continue

      const df = termDf.get(term) || 0
      const idf = Math.log(1 + N / (1 + df))
      const isDirect = contextTokenSet.has(term)
      const isPhrase = term.includes(' ') || term.includes('-')
      const fieldWeight = (inTitle ? 4.0 : 0) + (inTag ? 2.5 : 0) + (inBody ? 1.2 : 0)
      const sourceMultiplier = isDirect ? 1.65 : (isPhrase ? 1.25 : 0.85)

      score += fieldWeight * idf * sourceMultiplier
      if (isDirect || isPhrase) directHits++
    }

    // Bonus forte se il cluster primario del libro combacia con quello dell'articolo
    if (primaryCluster && entry.clusterId === primaryCluster.id) {
      score += 14
    } else if (secondaryCluster && entry.clusterId === secondaryCluster.id) {
      score += 4
    }

    // Piccola penalità leggera su titoli che non hanno alcun match diretto con il cluster primario
    const exposureTie = Math.min(1.5, (entry.item.impressionsCount || 0) / 500)
    const jitter = deterministicJitter(entry.item.id, seedNum) * 0.85

    return {
      entry,
      score,
      directHits,
      sortScore: score - exposureTie * 0.25 + jitter
    }
  })

  scored.sort((a, b) => b.sortScore - a.sortScore || b.directHits - a.directHits)

  const matchedOnly = scored.filter((s) => s.score >= 3.0)
  const usedFallback = matchedOnly.length === 0
  const sourceOrder = matchedOnly.length > 0 ? matchedOnly : scored

  const picked: DkpAdCampaign[] = []
  const usedTitles = new Set<string>()
  for (const row of sourceOrder) {
    if (picked.length >= limit) break
    const tKey = row.entry.item.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 34)
    if (usedTitles.has(tKey)) continue
    picked.push(row.entry.item)
    usedTitles.add(tKey)
  }
  if (picked.length < limit) {
    const pickedIds = new Set(picked.map((p) => p.id))
    for (const row of sourceOrder) {
      if (picked.length >= limit) break
      if (pickedIds.has(row.entry.item.id)) continue
      picked.push(row.entry.item)
      pickedIds.add(row.entry.item.id)
    }
  }

  return {
    items: picked.slice(0, limit),
    meta: {
      totalCatalog: pool.length,
      matchedCount: matchedOnly.length,
      detectedTopic: primaryCluster?.label || (contextTokens[0] ? contextTokens[0].toUpperCase() : null),
      usedFallback,
      limit
    }
  }
}

export function resolveSafeAdUrl(rawUrl: string): { url: string; isInternal: boolean } {
  const trimmed = String(rawUrl || '').trim()
  if (!trimmed || /^(javascript|data|vbscript):/i.test(trimmed)) {
    return { url: '/nodes', isInternal: true }
  }

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed)
      const host = parsed.hostname.toLowerCase()
      if (host === 'devkernelpulse.org' || host.endsWith('.devkernelpulse.org')) {
        const internalPath = `${parsed.pathname}${parsed.search}${parsed.hash}` || '/nodes'
        return resolveSafeAdUrl(internalPath)
      }
      return { url: parsed.toString(), isInternal: false }
    } catch {
      return { url: '/nodes', isInternal: true }
    }
  }

  const normalizedPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`
  const [basePath, queryPart] = normalizedPath.split('?')
  const cleanBase = basePath.replace(/\/+$/, '') || '/'

  if (LEGACY_ROUTE_REWRITES[cleanBase]) {
    const rewritten = LEGACY_ROUTE_REWRITES[cleanBase]
    return {
      url: queryPart && !rewritten.includes('?') ? `${rewritten}?${queryPart}` : rewritten,
      isInternal: true
    }
  }

  return { url: normalizedPath, isInternal: true }
}

function mapDbRowToCampaign(r: any, fallbackPlacement: AdPlacement = 'global'): DkpAdCampaign {
  const safe = resolveSafeAdUrl(r.target_url)
  const rawBilling = String(r.billing_model || 'HYBRID').toUpperCase()
  const billingModel: AdBillingModel =
    rawBilling === 'CLICKS' || rawBilling === 'IMPRESSIONS' || rawBilling === 'HYBRID'
      ? rawBilling
      : 'HYBRID'

  const rawStatus = String(r.status || 'active').toLowerCase()
  const status: DkpAdCampaign['status'] =
    rawStatus === 'paused' || rawStatus === 'exhausted' || rawStatus === 'pending'
      ? rawStatus
      : 'active'

  const base: DkpAdCampaign = {
    id: String(r.id),
    title: String(r.title || ''),
    tagline: String(r.tagline || ''),
    badge: String(r.badge || 'SPONSORED'),
    categoryTag: String(r.category_tag || r.badge || 'LIBRI AMAZON'),
    campaignKind: String(r.campaign_kind || '').toLowerCase() === 'affiliate' ? 'affiliate' : 'sponsored',
    ctaText: String(r.cta_text || 'Vedi su Amazon'),
    targetUrl: safe.url,
    isInternal: Boolean(r.is_internal) && safe.isInternal,
    placement: (r.placement || fallbackPlacement) as AdPlacement,
    tier: (r.tier || 'CLICKS_100') as AdTier,
    billingModel,
    accentColor: (r.accent_color || 'amber') as DkpAdCampaign['accentColor'],
    impressionsCount: Number(r.impressions_count || 0),
    clicksCount: Number(r.clicks_count || 0),
    maxImpressions: r.max_impressions !== null && r.max_impressions !== undefined ? Number(r.max_impressions) : null,
    maxClicks: r.max_clicks !== null && r.max_clicks !== undefined ? Number(r.max_clicks) : 100,
    buyerName: r.buyer_name ? String(r.buyer_name) : 'alexdpl',
    buyerEmail: r.buyer_email ? String(r.buyer_email) : undefined,
    status,
    createdAt: r.created_at ? new Date(r.created_at).toISOString() : undefined
  }

  const meta = inferCampaignMeta(base)
  return {
    ...base,
    topicLabel: meta.topicLabel,
    sourceLabel: meta.sourceLabel,
    isAmazon: meta.isAmazon,
    isBook: meta.isBook,
    cleanSnippet: meta.cleanSnippet
  }
}

export class DkpAdsService {
  private static schemaReady = false
  private static schemaPromise: Promise<{ importedFrom: string[]; totalRows: number }> | null = null

  static async ensureSchema(db: any): Promise<{ importedFrom: string[]; totalRows: number }> {
    const info = { importedFrom: [] as string[], totalRows: 0 }
    if (!db) return info
    if (this.schemaReady) return info
    if (this.schemaPromise) return this.schemaPromise

    this.schemaPromise = (async () => {
      try {
        if (!this.schemaReady) {
          await db.execute(sql`
            CREATE TABLE IF NOT EXISTS dkp_ads_campaigns (
              id VARCHAR(64) PRIMARY KEY,
              title VARCHAR(160) NOT NULL,
              tagline TEXT NOT NULL,
              badge VARCHAR(48) DEFAULT 'SPONSORED',
              category_tag VARCHAR(64) DEFAULT 'LIBRI AMAZON',
              campaign_kind VARCHAR(24) DEFAULT 'sponsored',
              cta_text VARCHAR(64) DEFAULT 'Vedi su Amazon',
              target_url TEXT NOT NULL,
              is_internal BOOLEAN DEFAULT FALSE,
              placement VARCHAR(32) DEFAULT 'global',
              tier VARCHAR(32) DEFAULT 'CLICKS_100',
              billing_model VARCHAR(24) DEFAULT 'HYBRID',
              accent_color VARCHAR(24) DEFAULT 'amber',
              buyer_name VARCHAR(120),
              buyer_email VARCHAR(160),
              buyer_api_key_hash VARCHAR(128),
              price_paid_cents INTEGER DEFAULT 0,
              impressions_count INTEGER DEFAULT 0,
              clicks_count INTEGER DEFAULT 0,
              max_impressions INTEGER DEFAULT 10000,
              max_clicks INTEGER DEFAULT 100,
              status VARCHAR(24) DEFAULT 'active',
              created_at TIMESTAMPTZ DEFAULT NOW(),
              expires_at TIMESTAMPTZ
            );
          `)

          await db.execute(sql`ALTER TABLE dkp_ads_campaigns ADD COLUMN IF NOT EXISTS category_tag VARCHAR(64) DEFAULT 'LIBRI AMAZON';`).catch(() => null)
          await db.execute(sql`ALTER TABLE dkp_ads_campaigns ADD COLUMN IF NOT EXISTS billing_model VARCHAR(24) DEFAULT 'HYBRID';`).catch(() => null)
          await db.execute(sql`ALTER TABLE dkp_ads_campaigns ADD COLUMN IF NOT EXISTS max_clicks INTEGER DEFAULT 100;`).catch(() => null)
          await db.execute(sql`ALTER TABLE dkp_ads_campaigns ADD COLUMN IF NOT EXISTS campaign_kind VARCHAR(24);`).catch(() => null)

          await db.execute(sql`
            UPDATE dkp_ads_campaigns
            SET campaign_kind = CASE
              WHEN UPPER(COALESCE(category_tag, '')) = 'LIBRI AMAZON'
                OR target_url ~* '(amazon\.|amzn\.|link\.amazon)'
                OR id LIKE 'legacy_%'
              THEN 'affiliate'
              ELSE 'sponsored'
            END
            WHERE campaign_kind IS NULL OR campaign_kind = '';
          `).catch(() => null)

          await db.execute(sql`
            ALTER TABLE dkp_ads_campaigns
            ALTER COLUMN campaign_kind SET DEFAULT 'sponsored';
          `).catch(() => null)

          await db.execute(sql`
            CREATE INDEX IF NOT EXISTS idx_dkp_ads_kind_status_placement
            ON dkp_ads_campaigns (campaign_kind, status, placement);
          `).catch(() => null)

          await db.execute(sql`
            UPDATE dkp_ads_campaigns
            SET
              max_clicks = COALESCE(max_clicks, 100),
              billing_model = COALESCE(NULLIF(billing_model, ''), 'HYBRID'),
              category_tag = COALESCE(NULLIF(category_tag, ''), COALESCE(badge, 'LIBRI AMAZON')),
              buyer_name = COALESCE(NULLIF(buyer_name, ''), 'alexdpl')
            WHERE max_clicks IS NULL OR billing_model IS NULL OR category_tag IS NULL OR buyer_name IS NULL;
          `).catch(() => null)

          const legacyCandidates = ['ads', 'ad_campaigns', 'affiliate_links']
          for (const tbl of legacyCandidates) {
            try {
              const colsRows = extractRows(
                await db.execute(sql`
                  SELECT column_name
                  FROM information_schema.columns
                  WHERE table_schema = 'public' AND table_name = ${tbl};
                `)
              )
              if (colsRows.length === 0) continue

              const cols = new Set(colsRows.map((c: any) => String(c.column_name)))
              const urlCol = cols.has('target_url') ? 'target_url' : cols.has('url') ? 'url' : null
              const titleCol = cols.has('title') ? 'title' : cols.has('name') ? 'name' : null
              if (!urlCol || !titleCol) continue

              const idExpr = cols.has('id') ? `'legacy_${tbl}_' || id::text` : `'legacy_${tbl}_' || md5(${urlCol})`
              const descCol = cols.has('tagline') ? 'tagline' : cols.has('snippet') ? 'snippet' : cols.has('description') ? 'description' : null
              const descExpr = descCol ? `COALESCE(NULLIF(${descCol}, ''), 'Risorsa consigliata dalla community DevKernelPulse.')` : `'Risorsa consigliata dalla community DevKernelPulse.'`
              const emailCol = cols.has('buyer_email') ? 'buyer_email' : cols.has('advertiser_email') ? 'advertiser_email' : cols.has('email') ? 'email' : null
              const emailExpr = emailCol ? emailCol : `NULL`
              const buyerExpr = cols.has('buyer_name') ? `COALESCE(NULLIF(buyer_name, ''), 'alexdpl')` : `'alexdpl'`
              const clicksCol = cols.has('clicks_count') ? 'clicks_count' : cols.has('clicks') ? 'clicks' : cols.has('used_credits') ? 'used_credits' : null
              const clicksExpr = clicksCol ? `COALESCE(${clicksCol}, 0)` : `0`
              const impCol = cols.has('impressions_count') ? 'impressions_count' : cols.has('impressions') ? 'impressions' : null
              const impExpr = impCol ? `COALESCE(${impCol}, 0)` : `0`
              const maxClicksCol = cols.has('max_clicks') ? 'max_clicks' : cols.has('budget_credits') ? 'budget_credits' : null
              const maxClicksExpr = maxClicksCol ? `GREATEST(COALESCE(${maxClicksCol}, 100), 100)` : `100`
              const statusExpr = cols.has('status') ? `LOWER(COALESCE(NULLIF(status, ''), 'active'))` : `'active'`
              const createdExpr = cols.has('created_at') ? `COALESCE(created_at, NOW())` : `NOW()`

              await db.execute(
                sql.raw(`
                  INSERT INTO dkp_ads_campaigns (
                    id, title, tagline, badge, category_tag, campaign_kind, cta_text, target_url, is_internal,
                    placement, tier, billing_model, accent_color, buyer_name, buyer_email,
                    impressions_count, clicks_count, max_impressions, max_clicks, status, created_at
                  )
                  SELECT
                    ${idExpr},
                    LEFT(COALESCE(${titleCol}, 'Libro Consigliato DKP'), 160),
                    ${descExpr},
                    'SPONSORED',
                    'LIBRI AMAZON',
                    'affiliate',
                    'Vedi su Amazon',
                    ${urlCol},
                    FALSE,
                    'global',
                    'CLICKS_100',
                    'CLICKS',
                    'amber',
                    ${buyerExpr},
                    ${emailExpr},
                    ${impExpr},
                    ${clicksExpr},
                    10000,
                    ${maxClicksExpr},
                    ${statusExpr},
                    ${createdExpr}
                  FROM ${tbl}
                  WHERE ${urlCol} IS NOT NULL AND ${urlCol} <> ''
                  ON CONFLICT (id) DO NOTHING;
                `)
              )
              info.importedFrom.push(tbl)
            } catch (err: any) {
              console.warn(`[DkpAdsService] Migrazione tabella ${tbl} ignorata:`, err?.message || err)
            }
          }

          await db.execute(sql`
            CREATE INDEX IF NOT EXISTS idx_dkp_ads_active_placement
            ON dkp_ads_campaigns (status, placement);
          `).catch(() => null)

          this.schemaReady = true
        }

        const countRows = extractRows(await db.execute(sql`SELECT COUNT(*)::int AS cnt FROM dkp_ads_campaigns;`))
        info.totalRows = Number(countRows[0]?.cnt || 0)
        return info
      } finally {
        this.schemaPromise = null
      }
    })()

    return this.schemaPromise
  }

  static async loadActivePool(
    db: any,
    placement: AdPlacement = 'global',
    includeAllPlacements = false,
    poolLimit = 500,
    campaignKind: 'affiliate' | 'sponsored' = 'affiliate'
  ): Promise<DkpAdCampaign[]> {
    if (!db) return []
    const safePoolLimit = Math.max(10, Math.min(500, Number(poolLimit || 500)))
    try {
      await this.ensureSchema(db)
      const rows = includeAllPlacements
        ? extractRows(
            await db.execute(sql`
              SELECT *
              FROM dkp_ads_campaigns
              WHERE LOWER(status) = 'active'
                AND COALESCE(campaign_kind, 'sponsored') = ${campaignKind}
                AND (
                  COALESCE(billing_model, 'HYBRID') = 'CLICKS'
                  OR max_impressions IS NULL
                  OR COALESCE(impressions_count, 0) < max_impressions
                )
                AND (
                  COALESCE(billing_model, 'HYBRID') = 'IMPRESSIONS'
                  OR max_clicks IS NULL
                  OR COALESCE(clicks_count, 0) < max_clicks
                )
                AND (expires_at IS NULL OR expires_at > NOW())
              ORDER BY created_at DESC, id DESC
              LIMIT ${safePoolLimit};
            `)
          )
        : extractRows(
            await db.execute(sql`
              SELECT *
              FROM dkp_ads_campaigns
              WHERE LOWER(status) = 'active'
                AND COALESCE(campaign_kind, 'sponsored') = ${campaignKind}
                AND (placement = ${placement} OR placement = 'global')
                AND (
                  COALESCE(billing_model, 'HYBRID') = 'CLICKS'
                  OR max_impressions IS NULL
                  OR COALESCE(impressions_count, 0) < max_impressions
                )
                AND (
                  COALESCE(billing_model, 'HYBRID') = 'IMPRESSIONS'
                  OR max_clicks IS NULL
                  OR COALESCE(clicks_count, 0) < max_clicks
                )
                AND (expires_at IS NULL OR expires_at > NOW())
              ORDER BY created_at DESC, id DESC
              LIMIT ${safePoolLimit};
            `)
          )
      return rows.map((r: any) => mapDbRowToCampaign(r, placement))
    } catch (err) {
      console.warn('[DkpAdsService.loadActivePool] Errore lettura catalogo:', err)
      return []
    }
  }

  static async serveContextual(
    db: any,
    options: ContextualServeOptions = {}
  ): Promise<{ items: DkpAdCampaign[]; meta: ContextualServeMeta }> {
    const placement = options.placement || 'global'
    const limit = Math.max(1, Math.min(500, Number(options.limit || 3)))
    const campaignKind = options.campaignKind || 'affiliate'
    const dbPool = await this.loadActivePool(db, placement, Boolean(options.includeAllPlacements), 500, campaignKind)

    if (dbPool.length === 0) {
      return {
        items: [],
        meta: {
          totalCatalog: 0,
          matchedCount: 0,
          detectedTopic: null,
          usedFallback: true,
          limit
        }
      }
    }

    return rankContextualCampaigns(dbPool, {
      topic: options.topic,
      tags: options.tags,
      limit,
      excludeIds: options.excludeIds,
      seed: options.seed
    })
  }

  static async listCampaigns(
    db: any,
    options: {
      buyerName?: string
      buyerEmail?: string
      isAdmin?: boolean
      scope?: 'all' | 'mine'
    } = {}
  ): Promise<{ campaigns: DkpAdCampaign[]; diagnostics: { importedFrom: string[]; totalRows: number } }> {
    if (!db) return { campaigns: [], diagnostics: { importedFrom: [], totalRows: 0 } }
    const diagnostics = await this.ensureSchema(db)

    const buyerName = String(options.buyerName || '').trim()
    const buyerEmail = String(options.buyerEmail || '').trim().toLowerCase()
    const isAdmin = Boolean(options.isAdmin)
    const showAll = isAdmin && options.scope !== 'mine'

    const rows = showAll
      ? extractRows(
          await db.execute(sql`
            SELECT *
            FROM dkp_ads_campaigns
            ORDER BY created_at DESC, id DESC
            LIMIT 500;
          `)
        )
      : extractRows(
          await db.execute(sql`
            SELECT *
            FROM dkp_ads_campaigns
            WHERE (${buyerName} <> '' AND LOWER(COALESCE(buyer_name, '')) = LOWER(${buyerName}))
               OR (${buyerEmail} <> '' AND LOWER(COALESCE(buyer_email, '')) = LOWER(${buyerEmail}))
               OR (${isAdmin} AND COALESCE(buyer_name, '') = '')
            ORDER BY created_at DESC, id DESC
            LIMIT 500;
          `)
        )

    return {
      campaigns: rows.map((r) => mapDbRowToCampaign(r, 'global')),
      diagnostics
    }
  }

  static buildSponsoredBatchFromPool(
    sponsoredPool: DkpAdCampaign[],
    placement: AdPlacement = 'nodeTalks',
    count = 3
  ): { items: DkpAdCampaign[]; activeSponsoredCount: number } {
    const safeCount = Math.max(1, Math.min(50, Number(count || 3)))
    // Nessun inserzionista attivo => widget nascosto ovunque (niente House Ads finche non parte la prima campagna)
    if (!Array.isArray(sponsoredPool) || sponsoredPool.length === 0) {
      return { items: [], activeSponsoredCount: 0 }
    }

    const tierRank = (tier: AdTier): number => {
      switch (tier) {
        case 'ECOSYSTEM_TAKEOVER': return 1
        case 'PRO_NODE': return 2
        case 'CLICKS_100': return 3
        case 'STARTER': return 4
        default: return 5
      }
    }

    const ranked = [...sponsoredPool].sort((a, b) => {
      const tr = tierRank(a.tier) - tierRank(b.tier)
      if (tr !== 0) return tr
      const clDiff = (a.clicksCount || 0) - (b.clicksCount || 0)
      if (Math.abs(clDiff) > 20) return clDiff
      const impDiff = (a.impressionsCount || 0) - (b.impressionsCount || 0)
      if (Math.abs(impDiff) > 200) return impDiff
      return Math.random() - 0.5
    })

    const pickedPaid = ranked.slice(0, safeCount)
    const usedIds = new Set(pickedPaid.map((c) => c.id))
    const houseFill = DKP_HOUSE_CAMPAIGNS
      .filter((h) => !usedIds.has(h.id))
      .map((h) => ({ ...h, campaignKind: 'sponsored' as const, placement }))

    return {
      items: [...pickedPaid, ...houseFill].slice(0, safeCount),
      activeSponsoredCount: sponsoredPool.length
    }
  }

  static async serveSponsoredBatch(
    db: any,
    placement: AdPlacement = 'nodeTalks',
    count = 3
  ): Promise<{ items: DkpAdCampaign[]; activeSponsoredCount: number }> {
    const externalPool = await this.loadActivePool(db, placement, false, 100, 'sponsored')
    return this.buildSponsoredBatchFromPool(externalPool, placement, count)
  }

  static async serveCampaign(db: any, placement: AdPlacement = 'nodeTalks'): Promise<DkpAdCampaign | null> {
    const { items } = await this.serveSponsoredBatch(db, placement, 1)
    return items[0] || null
  }

  static async serveBatch(
    db: any,
    placement: AdPlacement = 'nodeTalks',
    count = 3
  ): Promise<DkpAdCampaign[]> {
    const { items } = await this.serveSponsoredBatch(db, placement, count)
    return items
  }

  static async trackEvent(db: any, campaignId: string, eventType: 'impression' | 'click'): Promise<void> {
    if (!db || !campaignId || campaignId.startsWith('house-') || campaignId.startsWith('vault-book-')) return

    await this.ensureSchema(db)

    if (eventType === 'impression') {
      await db.execute(sql`
        UPDATE dkp_ads_campaigns
        SET
          impressions_count = COALESCE(impressions_count, 0) + 1,
          status = CASE
            WHEN COALESCE(billing_model, 'HYBRID') IN ('IMPRESSIONS', 'HYBRID')
              AND max_impressions IS NOT NULL
              AND (COALESCE(impressions_count, 0) + 1) >= max_impressions
            THEN 'exhausted'
            ELSE status
          END
        WHERE id = ${campaignId} AND LOWER(status) = 'active';
      `)
    } else if (eventType === 'click') {
      await db.execute(sql`
        UPDATE dkp_ads_campaigns
        SET
          clicks_count = COALESCE(clicks_count, 0) + 1,
          status = CASE
            WHEN COALESCE(billing_model, 'HYBRID') IN ('CLICKS', 'HYBRID')
              AND max_clicks IS NOT NULL
              AND (COALESCE(clicks_count, 0) + 1) >= max_clicks
            THEN 'exhausted'
            ELSE status
          END
        WHERE id = ${campaignId};
      `)
    }
  }

  static async createPaidCampaign(
    db: any,
    payload: {
      title: string
      tagline: string
      badge?: string
      categoryTag?: string
      campaignKind?: 'affiliate' | 'sponsored'
      ctaText?: string
      targetUrl: string
      placement?: AdPlacement
      tier?: Exclude<AdTier, 'HOUSE'>
      billingModel?: AdBillingModel
      maxClicks?: number
      maxImpressions?: number
      accentColor?: DkpAdCampaign['accentColor']
      buyerName: string
      buyerEmail: string
      apiKey?: string
    }
  ): Promise<DkpAdCampaign> {
    await this.ensureSchema(db)

    const tierConfigs: Record<Exclude<AdTier, 'HOUSE'>, { maxImpressions: number; maxClicks: number; priceCents: number; days: number }> = {
      CLICKS_100: { maxImpressions: 25_000, maxClicks: 100, priceCents: 0, days: 90 },
      STARTER: { maxImpressions: 10_000, maxClicks: 100, priceCents: 4900, days: 30 },
      PRO_NODE: { maxImpressions: 50_000, maxClicks: 500, priceCents: 14900, days: 60 },
      ECOSYSTEM_TAKEOVER: { maxImpressions: 200_000, maxClicks: 2000, priceCents: 39900, days: 90 }
    }

    const billingModel: AdBillingModel =
      payload.billingModel && ['CLICKS', 'IMPRESSIONS', 'HYBRID'].includes(payload.billingModel)
        ? payload.billingModel
        : 'CLICKS'

    const selectedTier: Exclude<AdTier, 'HOUSE'> =
      payload.tier && tierConfigs[payload.tier]
        ? payload.tier
        : billingModel === 'CLICKS'
          ? 'CLICKS_100'
          : 'PRO_NODE'

    const cfg = tierConfigs[selectedTier]
    const maxClicks = payload.maxClicks ? Math.max(10, Number(payload.maxClicks)) : cfg.maxClicks
    const maxImpressions = payload.maxImpressions ? Math.max(1000, Number(payload.maxImpressions)) : cfg.maxImpressions

    const safeLink = resolveSafeAdUrl(payload.targetUrl)
    const id = `ads_${crypto.randomBytes(6).toString('hex')}`
    const apiKeyHash = payload.apiKey
      ? (() => {
          const salt = crypto.randomBytes(16).toString('hex')
          const derived = crypto.scryptSync(String(payload.apiKey), salt, 32).toString('hex')
          return `${salt}:${derived}`
        })()
      : null

    const cleanTitle = String(payload.title).trim().slice(0, 160)
    const cleanTagline = String(payload.tagline || 'Risorsa tecnica consigliata dalla community DevKernelPulse.').trim().slice(0, 320)
    const cleanBadge = String(payload.badge || 'SPONSORED').trim().toUpperCase().slice(0, 32)
    const cleanCampaignKind: 'affiliate' | 'sponsored' = payload.campaignKind === 'affiliate' ? 'affiliate' : 'sponsored'
    const cleanCategoryTag = String(payload.categoryTag || (cleanCampaignKind === 'affiliate' ? 'LIBRI AMAZON' : 'SPONSORED')).trim().toUpperCase().slice(0, 48)
    const cleanCta = String(payload.ctaText || 'Vedi su Amazon').trim().slice(0, 40)
    const cleanPlacement: AdPlacement = payload.placement || 'global'
    const cleanColor = payload.accentColor || 'amber'
    const cleanBuyerName = String(payload.buyerName || 'alexdpl').trim()
    const cleanBuyerEmail = String(payload.buyerEmail || '').trim().toLowerCase()
    const intervalLiteral = `${cfg.days} days`

    await db.execute(sql`
      INSERT INTO dkp_ads_campaigns (
        id, title, tagline, badge, category_tag, campaign_kind, cta_text, target_url, is_internal,
        placement, tier, billing_model, accent_color, buyer_name, buyer_email, buyer_api_key_hash,
        price_paid_cents, max_impressions, max_clicks, status, expires_at
      ) VALUES (
        ${id}, ${cleanTitle}, ${cleanTagline}, ${cleanBadge}, ${cleanCategoryTag}, ${cleanCampaignKind}, ${cleanCta}, ${safeLink.url}, ${safeLink.isInternal},
        ${cleanPlacement}, ${selectedTier}, ${billingModel}, ${cleanColor}, ${cleanBuyerName}, ${cleanBuyerEmail}, ${apiKeyHash},
        ${cfg.priceCents}, ${maxImpressions}, ${maxClicks}, 'active', NOW() + (${intervalLiteral})::INTERVAL
      );
    `)

    return {
      id,
      title: cleanTitle,
      tagline: cleanTagline,
      badge: cleanBadge,
      categoryTag: cleanCategoryTag,
      campaignKind: cleanCampaignKind,
      ctaText: cleanCta,
      targetUrl: safeLink.url,
      isInternal: safeLink.isInternal,
      placement: cleanPlacement,
      tier: selectedTier,
      billingModel,
      accentColor: cleanColor,
      impressionsCount: 0,
      clicksCount: 0,
      maxImpressions,
      maxClicks,
      buyerName: cleanBuyerName,
      buyerEmail: cleanBuyerEmail,
      status: 'active'
    }
  }

  static async updateCampaign(
    db: any,
    id: string,
    action: { type: 'status'; status: 'active' | 'paused' } | { type: 'topup'; addClicks?: number; addImpressions?: number }
  ): Promise<DkpAdCampaign | null> {
    await this.ensureSchema(db)

    if (action.type === 'topup') {
      const addClicks = Math.max(10, Number(action.addClicks || 100))
      const addImpressions = Math.max(1000, Number(action.addImpressions || 10000))
      const rows = extractRows(
        await db.execute(sql`
          UPDATE dkp_ads_campaigns
          SET
            max_clicks = COALESCE(max_clicks, 100) + ${addClicks},
            max_impressions = COALESCE(max_impressions, 10000) + ${addImpressions},
            status = 'active',
            expires_at = GREATEST(COALESCE(expires_at, NOW()), NOW()) + INTERVAL '60 days'
          WHERE id = ${id}
          RETURNING *;
        `)
      )
      return rows[0] ? mapDbRowToCampaign(rows[0]) : null
    }

    const rows = extractRows(
      await db.execute(sql`
        UPDATE dkp_ads_campaigns
        SET status = ${action.status}
        WHERE id = ${id}
        RETURNING *;
      `)
    )
    return rows[0] ? mapDbRowToCampaign(rows[0]) : null
  }

  static async deleteCampaign(db: any, id: string): Promise<boolean> {
    await this.ensureSchema(db)
    await db.execute(sql`DELETE FROM dkp_ads_campaigns WHERE id = ${id};`)
    return true
  }
}