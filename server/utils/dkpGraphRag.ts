// server/utils/dkpGraphRag.ts
// Sentinel GraphRAG (PulseGraph Engine) - Pure SQL + multi-tenant + ABSTAIN gate
import { createHash } from 'node:crypto'
import { getSql } from '~~/server/utils/db'

export type GraphRagMode = 'fast' | 'audit' | 'diff'
export type GraphRagVerdict = 'PASS' | 'WARN' | 'ABSTAIN'
export type SentinelCheckStatus = 'PASS' | 'WARN' | 'SKIP'

export const SENTINEL_GRAPHRAG_ENGINE_VERSION = 'pulsegraph-sql-v2.8.0'

export interface GraphRagQueryInput {
  query: string
  tenantId?: string
  tier?: string
  apiKeyId?: number | null
  apiKeySource?: string | null
  mode?: GraphRagMode
  maxHops?: number
  topK?: number
}

export interface GraphRagNodeRow {
  id: string
  node_type: string
  external_key: string
  label: string
  ref_path?: string | null
  metadata?: Record<string, any> | null
  vault_sha256: string
  relevance_score: number
  hop: number
  via_relation?: string | null
}

export interface GraphRagEdgeRow {
  from: string
  relation: string
  to: string
  weight: number
  evidence?: Record<string, any> | null
  vault_sha256?: string | null
}

export interface SentinelVerdictItem {
  status: SentinelCheckStatus
  note: string
}

export interface GraphRagQueryResponse {
  runId: number | null
  verdict: GraphRagVerdict
  confidence: number
  answer: string
  abstainReason?: string
  matchedTokens: string[]
  missingTokens: string[]
  citations: Array<{
    nodeKey: string
    kind: string
    label: string
    refPath?: string
    sha256: string
    hop: number
    score: number
  }>
  evidencePath: Array<{
    from: string
    relation: string
    to: string
    weight: number
    sha256?: string
  }>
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

const DEFAULT_TENANT = 'dkp_public'
const CACHE_TTL_MS = 45_000
const CACHE_MAX_ENTRIES = 200
const STATEMENT_TIMEOUT_MS = 800

const STOPWORDS = new Set([
  // IT
  'il', 'lo', 'la', 'le', 'li', 'di', 'da', 'in', 'su', 'al', 'un', 'ad', 'ed',
  'se', 'si', 'ma', 'no', 'ha', 'ho', 'va', 'ne', 'ci', 'vi', 'ti', 'mi', 'ce',
  'che', 'chi', 'cui', 'del', 'della', 'dello', 'degli', 'delle', 'nel', 'nella',
  'nello', 'negli', 'nelle', 'sul', 'sulla', 'sullo', 'sugli', 'sulle', 'con', 'per',
  'tra', 'fra', 'come', 'cosa', 'dove', 'quando', 'perche', 'qual', 'quale', 'quali',
  'sono', 'siamo', 'essere', 'avere', 'fare', 'viene', 'vengono', 'funziona',
  'funzionano', 'gestisce', 'usa', 'usare', 'nostro', 'nostra', 'nostri', 'nostre',
  'questo', 'questa', 'questi', 'queste', 'quello', 'quella', 'stato', 'stata',
  'alle', 'alla', 'allo', 'agli', 'una', 'uno', 'gli', 'non', 'piu', 'poi', 'anche',
  'solo', 'suo', 'sua', 'configurato', 'configurata', 'configurazione', 'configurare',
  'impostato', 'impostata',
  // EN
  'is', 'it', 'of', 'on', 'at', 'to', 'by', 'as', 'an', 'or', 'be', 'do', 'if',
  'my', 'we', 'us', 'me', 'no', 'so', 'up',
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'what', 'when', 'where',
  'which', 'how', 'does', 'are', 'was', 'were', 'been', 'have', 'has', 'had',
  'our', 'your', 'about', 'into', 'over', 'after', 'before', 'can', 'will', 'should',
  'configured', 'setup'
])

const SECRET_PATTERNS: Array<{ re: RegExp; replacement: string }> = [
  { re: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, replacement: '[REDACTED_PRIVATE_KEY]' },
  { re: /\bdkp_live_[A-Za-z0-9_-]{8,}\b/g, replacement: 'dkp_live_[REDACTED]' },
  { re: /\bsk-[A-Za-z0-9_-]{16,}\b/g, replacement: 'sk-[REDACTED]' },
  { re: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{16,}\b/g, replacement: '[REDACTED_GH_TOKEN]' },
  { re: /\bAKIA[0-9A-Z]{16}\b/g, replacement: '[REDACTED_AWS_KEY]' },
  { re: /postgres(?:ql)?:\/\/[^\s"'`]+/gi, replacement: 'postgresql://[REDACTED]' },
  { re: /Bearer\s+[A-Za-z0-9._~+/=-]{16,}/gi, replacement: 'Bearer [REDACTED]' },
  { re: /\b([A-Z0-9_]*(?:SECRET|TOKEN|PASSWORD|API_KEY|PRIVATE_KEY)[A-Z0-9_]*)\s*[:=]\s*["']?[^\s"',;}]{6,}["']?/gi, replacement: '$1=[REDACTED]' }
]

const publicCache = new Map<string, { expiresAt: number; value: GraphRagQueryResponse }>()

export function sanitizePublicTerminology(input: string): string {
  if (!input) return ''
  return String(input)
    .replace(/\bblockchain\s+vault\s+ledger\b/gi, 'Verifiable Hash-Chained Vault Ledger')
    .replace(/(^|[\s'’])in\s+blockchain(?=$|[\s.,;:!?)]+)/gi, '$1su Verifiable Hash-Chained Ledger')
    .replace(/\bblockchain\b/gi, 'Verifiable Hash-Chained Ledger')
    .replace(/\bmainnet\b/gi, 'Audit Ledger')
    .replace(/\bon-chain\b/gi, 'verificato con hash SHA-256')
}

export function redactSecrets(input: string): string {
  if (!input) return ''
  let out = String(input)
  for (const { re, replacement } of SECRET_PATTERNS) {
    out = out.replace(re, replacement)
  }
  return out
}

function sha256Hex(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex')
}

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return '[' + value.map((v) => canonicalJson(v)).join(',') + ']'
  const obj = value as Record<string, unknown>
  const keys = Object.keys(obj).sort()
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonicalJson(obj[k])).join(',') + '}'
}

export function computeNodeSha256(
  nodeType: string,
  externalKey: string,
  metadata: Record<string, unknown> = {}
): string {
  return sha256Hex(`${nodeType}:${externalKey}:${canonicalJson(metadata)}`)
}

export function computeEdgeSha256(
  sourceKey: string,
  relationType: string,
  targetKey: string,
  evidence: Record<string, unknown> = {}
): string {
  return sha256Hex(`${sourceKey}:${relationType}:${targetKey}:${canonicalJson(evidence)}`)
}

function normalizeText(raw: string): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

export function extractQueryTokens(rawQuery: string): string[] {
  const cleaned = normalizeText(redactSecrets(rawQuery))
  const parts = cleaned.split(/[^a-z0-9_]+/).filter(Boolean)
  const seen = new Set<string>()
  const tokens: string[] = []
  for (const p of parts) {
    if (p.length < 2) continue
    if (STOPWORDS.has(p)) continue
    if (/^\d$/.test(p)) continue
    if (seen.has(p)) continue
    seen.add(p)
    tokens.push(p)
    if (tokens.length >= 12) break
  }
  return tokens
}

function buildSafeOrTsQuery(tokens: string[]): string {
  return tokens
    .map((t) => {
      const safe = t.replace(/[^a-z0-9_]/g, '')
      if (!safe) return ''
      return safe.length >= 4 && !/^\d+$/.test(safe) ? `${safe}:*` : safe
    })
    .filter(Boolean)
    .join(' | ')
}

function clampHopsByTier(requested: number | undefined, tier: string): number {
  const upperTier = String(tier || 'FREE').trim().toUpperCase()
  const tierCap = ['PRO', 'ENTERPRISE', 'ADMIN', 'SUPERADMIN'].includes(upperTier) ? 2 : 1
  const raw = typeof requested === 'number' && Number.isFinite(requested) ? Math.floor(requested) : tierCap
  return Math.max(0, Math.min(raw, tierCap))
}

function parseSubgraph(raw: unknown): { nodes: GraphRagNodeRow[]; edges: GraphRagEdgeRow[] } {
  if (!raw) return { nodes: [], edges: [] }
  const obj = typeof raw === 'string' ? JSON.parse(raw) : (raw as any)
  return {
    nodes: Array.isArray(obj?.nodes) ? obj.nodes : [],
    edges: Array.isArray(obj?.edges) ? obj.edges : []
  }
}

function extractRows(res: any): any[] {
  if (Array.isArray(res)) return res
  if (Array.isArray(res?.rows)) return res.rows
  return []
}

function isValidSha256(hash: unknown): boolean {
  return typeof hash === 'string' && /^[a-f0-9]{64}$/i.test(hash)
}

function tokenMatchesText(token: string, haystack: string): boolean {
  if (token.length <= 2) {
    const re = new RegExp(`(^|[^a-z0-9_])${token}([^a-z0-9_]|$)`, 'i')
    return re.test(haystack)
  }
  return haystack.includes(token)
}

function getFromCache(key: string): GraphRagQueryResponse | null {
  const hit = publicCache.get(key)
  if (!hit) return null
  if (Date.now() > hit.expiresAt) {
    publicCache.delete(key)
    return null
  }
  return hit.value
}

function setInCache(key: string, value: GraphRagQueryResponse): void {
  if (publicCache.size >= CACHE_MAX_ENTRIES) {
    const oldestKey = publicCache.keys().next().value
    if (oldestKey) publicCache.delete(oldestKey)
  }
  publicCache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, value })
}

function evaluateSentinels(
  nodes: GraphRagNodeRow[],
  edges: GraphRagEdgeRow[],
  mode: GraphRagMode,
  abstained: boolean
): GraphRagQueryResponse['sentinels'] {
  if (abstained) {
    return {
      archGuard: { status: 'SKIP', note: 'ABSTAIN preventivo: prove insufficienti nel grafo (0 token AI consumati).' },
      securityWatch: { status: 'SKIP', note: 'Nessun sottografo valido su cui eseguire controlli SAST.' },
      snippetMaster: { status: 'SKIP', note: 'Nessuno snippet o arco MITIGATES da validare.' }
    }
  }

  const violations = edges.filter((e) => e.relation === 'VIOLATES')
  const policyOrRuleNodes = nodes.filter((n) => ['ARCH_RULE', 'POLICY', 'FILE', 'ENDPOINT'].includes(n.node_type))
  const archGuard: SentinelVerdictItem = violations.length > 0
    ? { status: 'WARN', note: `Rilevate ${violations.length} relazioni VIOLATES nel sottografo.` }
    : policyOrRuleNodes.length > 0
      ? { status: 'PASS', note: `Verificati ${policyOrRuleNodes.length} nodi architetturali/policy senza violazioni aperte.` }
      : { status: 'PASS', note: 'Nessuna violazione architetturale rilevata nei nodi citati.' }

  const findingNodes = nodes.filter((n) => ['CWE', 'CVE'].includes(n.node_type))
  const mitigatedTargets = new Set(
    edges
      .filter((e) => e.relation === 'MITIGATES' && e.weight >= 0.8 && isValidSha256(e.vault_sha256))
      .map((e) => e.to)
  )
  const unmitigated = findingNodes.filter((f) => !mitigatedTargets.has(f.external_key))
  const exploits = edges.filter((e) => e.relation === 'EXPLOITS')
  const securityWatch: SentinelVerdictItem = unmitigated.length > 0
    ? { status: 'WARN', note: `${unmitigated.length} finding CWE/CVE privi di arco MITIGATES firmato SHA-256 (weight >= 0.8).` }
    : exploits.length > 0 && findingNodes.length === 0
      ? { status: 'WARN', note: `Presenti ${exploits.length} relazioni EXPLOITS nel percorso.` }
      : { status: 'PASS', note: findingNodes.length > 0 ? 'Tutti i finding CWE/CVE citati hanno mitigazione verificata SHA-256.' : 'Nessun finding critico privo di mitigazione nel sottografo.' }

  const unhashedMitigations = edges.filter(
    (e) => e.relation === 'MITIGATES' && e.weight >= 0.8 && !isValidSha256(e.vault_sha256)
  )
  const badNodeHashes = nodes.filter((n) => !isValidSha256(n.vault_sha256))
  const snippetMaster: SentinelVerdictItem = mode === 'fast' && unhashedMitigations.length === 0 && badNodeHashes.length === 0
    ? { status: 'PASS', note: 'Integrita hash SHA-256 confermata su nodi e mitigazioni (mode fast).' }
    : unhashedMitigations.length > 0 || badNodeHashes.length > 0
      ? { status: 'WARN', note: `Hash SHA-256 mancanti o non conformi: ${unhashedMitigations.length} archi MITIGATES, ${badNodeHashes.length} nodi.` }
      : { status: 'PASS', note: 'Tutte le citazioni e gli archi rispettano la firma SHA-256.' }

  return { archGuard, securityWatch, snippetMaster }
}

function buildGroundedAnswer(
  nodes: GraphRagNodeRow[],
  edges: GraphRagEdgeRow[],
  sentinels: GraphRagQueryResponse['sentinels']
): string {
  const topNodes = nodes.slice(0, 4).map((n) => {
    const loc = n.ref_path ? ` (${n.ref_path})` : ''
    return `${n.external_key}${loc}: ${sanitizePublicTerminology(redactSecrets(n.label))}`
  })
  const topEdges = edges.slice(0, 4).map((e) => `${e.from} --[${e.relation} ${Number(e.weight).toFixed(2)}]--> ${e.to}`)

  const lines = [
    `Trovati ${nodes.length} nodi verificati e ${edges.length} relazioni nell'Evidence Path.`
  ]
  if (topNodes.length > 0) {
    lines.push('Nodi principali: ' + topNodes.join(' | ') + '.')
  }
  if (topEdges.length > 0) {
    lines.push('Percorso prove: ' + topEdges.join(' ; ') + '.')
  }
  lines.push(
    `Verdetti Sentinelle -> ArchGuard: ${sentinels.archGuard.status}, SecurityWatch: ${sentinels.securityWatch.status}, SnippetMaster: ${sentinels.snippetMaster.status}.`
  )
  return lines.join(' ')
}

async function runSubgraphQuery(
  sql: any,
  tsQuery: string,
  tenantId: string,
  topK: number,
  maxHops: number
): Promise<{ nodes: GraphRagNodeRow[]; edges: GraphRagEdgeRow[]; degradedFallback: boolean }> {
  const buildQuery = (hops: number) => sql`
    WITH RECURSIVE anchors AS (
      SELECT
        id, node_type, external_key, label, ref_path, metadata, vault_sha256,
        ts_rank_cd(search_tsv, to_tsquery('simple', ${tsQuery}))::float8 AS similarity,
        0 AS hop
      FROM dkp_graph_nodes
      WHERE tenant_id = ${tenantId}
        AND search_tsv @@ to_tsquery('simple', ${tsQuery})
      ORDER BY similarity DESC
      LIMIT ${topK}::int
    ),
    graph_walk AS (
      SELECT
        id, node_type, external_key, label, ref_path, metadata, vault_sha256,
        similarity AS score,
        hop,
        ARRAY[id] AS visited_path,
        NULL::uuid AS via_edge_id,
        NULL::varchar(64) AS via_relation
      FROM anchors

      UNION ALL

      SELECT
        n.id, n.node_type, n.external_key, n.label, n.ref_path, n.metadata, n.vault_sha256,
        (gw.score * e.weight * 0.85)::float8 AS score,
        gw.hop + 1 AS hop,
        gw.visited_path || n.id,
        e.id AS via_edge_id,
        e.relation_type AS via_relation
      FROM graph_walk gw
      JOIN dkp_graph_edges e
        ON e.tenant_id = ${tenantId}
       AND e.weight >= 0.4
       AND (e.source_id = gw.id OR e.target_id = gw.id)
      JOIN dkp_graph_nodes n
        ON n.tenant_id = ${tenantId}
       AND n.id = CASE WHEN e.source_id = gw.id THEN e.target_id ELSE e.source_id END
      WHERE gw.hop < ${hops}::int
        AND NOT (n.id = ANY(gw.visited_path))
    ),
    ranked_nodes AS (
      SELECT DISTINCT ON (id)
        id, node_type, external_key, label, ref_path, metadata, vault_sha256,
        ROUND(score::numeric, 4) AS relevance_score,
        hop,
        via_relation
      FROM graph_walk
      ORDER BY id, score DESC
      LIMIT 40
    ),
    walked_edges AS (
      SELECT DISTINCT
        sn.external_key AS "from",
        e.relation_type AS relation,
        tn.external_key AS "to",
        e.weight,
        e.evidence,
        e.vault_sha256
      FROM (SELECT DISTINCT via_edge_id FROM graph_walk WHERE via_edge_id IS NOT NULL) we
      JOIN dkp_graph_edges e ON e.id = we.via_edge_id AND e.tenant_id = ${tenantId}
      JOIN dkp_graph_nodes sn ON sn.id = e.source_id AND sn.tenant_id = ${tenantId}
      JOIN dkp_graph_nodes tn ON tn.id = e.target_id AND tn.tenant_id = ${tenantId}
      WHERE e.source_id IN (SELECT id FROM ranked_nodes)
        AND e.target_id IN (SELECT id FROM ranked_nodes)
    )
    SELECT jsonb_build_object(
      'nodes', COALESCE((SELECT jsonb_agg(to_jsonb(rn) ORDER BY rn.hop ASC, rn.relevance_score DESC) FROM ranked_nodes rn), '[]'::jsonb),
      'edges', COALESCE((SELECT jsonb_agg(to_jsonb(ed) ORDER BY ed.weight DESC) FROM walked_edges ed), '[]'::jsonb)
    ) AS subgraph;
  `

  try {
    const txRes = await sql.transaction(
      [
        sql`SET LOCAL statement_timeout = '800ms'`,
        buildQuery(maxHops)
      ],
      { readOnly: true }
    )
    const rows = extractRows(txRes?.[1])
    const parsed = parseSubgraph(rows[0]?.subgraph)
    return { ...parsed, degradedFallback: false }
  } catch (err: any) {
    // Degradazione graceful a hop = 0 su timeout statement (57014)
    const code = String(err?.code || '')
    if (code === '57014' && maxHops > 0) {
      const fbRows = extractRows(await buildQuery(0))
      const parsed = parseSubgraph(fbRows[0]?.subgraph)
      return { ...parsed, degradedFallback: true }
    }
    throw err
  }
}

async function logGraphRun(
  sql: any,
  payload: {
    tenantId: string
    apiKeyId: number | null
    queryHash: string
    mode: GraphRagMode
    hops: number
    verdict: GraphRagVerdict
    latencyMs: number
    trace: Record<string, unknown>
  }
): Promise<number | null> {
  try {
    const rows = extractRows(await sql`
      INSERT INTO dkp_graph_runs (tenant_id, api_key_id, query_hash, mode, hops, verdict, latency_ms, trace_jsonb)
      VALUES (
        ${payload.tenantId},
        ${payload.apiKeyId},
        ${payload.queryHash},
        ${payload.mode},
        ${payload.hops},
        ${payload.verdict},
        ${payload.latencyMs},
        ${JSON.stringify(payload.trace)}::jsonb
      )
      RETURNING id;
    `)
    return rows[0]?.id ? Number(rows[0].id) : null
  } catch {
    return null
  }
}

export async function executeSentinelGraphRagQuery(
  input: GraphRagQueryInput
): Promise<GraphRagQueryResponse> {
  const startedAt = Date.now()
  const tenantId = String(input.tenantId || DEFAULT_TENANT).trim() || DEFAULT_TENANT
  const mode: GraphRagMode = input.mode === 'fast' || input.mode === 'diff' ? input.mode : 'audit'
  const topK = Math.max(1, Math.min(20, Math.floor(Number(input.topK) || 5)))
  const hopsAllowed = clampHopsByTier(input.maxHops, input.tier || 'FREE')
  const safeQuery = redactSecrets(String(input.query || '').trim()).slice(0, 500)
  const queryHash = sha256Hex(`${tenantId}|${safeQuery.toLowerCase()}`)
  const cacheKey = sha256Hex(`${tenantId}|${mode}|${hopsAllowed}|${topK}|${safeQuery.toLowerCase()}`)

  if (tenantId === DEFAULT_TENANT) {
    const cached = getFromCache(cacheKey)
    if (cached) {
      return { ...cached, cached: true, latencyMs: Math.max(1, Date.now() - startedAt) }
    }
  }

  const tokens = extractQueryTokens(safeQuery)
  if (tokens.length === 0) {
    const sentinels = evaluateSentinels([], [], mode, true)
    return {
      runId: null,
      verdict: 'ABSTAIN',
      confidence: 0,
      answer: 'Non ho prove sufficienti per rispondere: riformula la domanda includendo termini tecnici, file, endpoint o codici CWE.',
      abstainReason: 'Query priva di token tecnici significativi.',
      matchedTokens: [],
      missingTokens: [],
      citations: [],
      evidencePath: [],
      sentinels,
      hopsUsed: 0,
      degradedFallback: false,
      cached: false,
      latencyMs: Math.max(1, Date.now() - startedAt)
    }
  }

  const sql = getSql()
  const tsQuery = buildSafeOrTsQuery(tokens)
  const { nodes, edges, degradedFallback } = await runSubgraphQuery(sql, tsQuery, tenantId, topK, hopsAllowed)

  const corpus = normalizeText(
    nodes
      .map((n) => `${n.external_key} ${n.label} ${n.ref_path || ''} ${JSON.stringify(n.metadata || {})}`)
      .join(' ')
  )
  const matchedTokens = tokens.filter((t) => tokenMatchesText(t, corpus))
  const missingTokens = tokens.filter((t) => !matchedTokens.includes(t))
  const coverage = tokens.length > 0 ? matchedTokens.length / tokens.length : 0
  const bestScore = nodes.reduce((max, n) => Math.max(max, Number(n.relevance_score || 0)), 0)

  const anchorNodes = nodes.filter((n) => Number(n.hop || 0) === 0)
  const bestAnchorMatches = anchorNodes.reduce((max, n) => {
    const nodeText = normalizeText(`${n.external_key} ${n.label} ${n.ref_path || ''} ${JSON.stringify(n.metadata || {})}`)
    const hits = tokens.filter((tok) => tokenMatchesText(tok, nodeText)).length
    return Math.max(max, hits)
  }, 0)

  const mustAbstain =
    nodes.length === 0 ||
    bestScore <= 0 ||
    (tokens.length === 1 && matchedTokens.length < 1) ||
    (tokens.length === 2 && matchedTokens.length < 2) ||
    (tokens.length >= 3 && (coverage < 0.5 || bestAnchorMatches < 2))

  const sentinels = evaluateSentinels(nodes, edges, mode, mustAbstain)
  const hopsUsed = nodes.reduce((m, n) => Math.max(m, Number(n.hop || 0)), 0)

  let verdict: GraphRagVerdict
  let confidence: number
  let answer: string
  let abstainReason: string | undefined

  if (mustAbstain) {
    verdict = 'ABSTAIN'
    confidence = Number((coverage * 0.4).toFixed(2))
    abstainReason = nodes.length === 0
      ? 'Nessun nodo verificato corrisponde ai termini richiesti nel grafo.'
      : coverage < 0.5
        ? `Copertura prove insufficiente (${matchedTokens.length}/${tokens.length} token trovati nel grafo, minimo 50%).`
        : `Nessun singolo nodo anchor concentra almeno 2 termini chiave (max ${bestAnchorMatches}).`
    answer = `ABSTAIN: non dispongo di prove sufficienti nel grafo ${tenantId} per rispondere senza allucinare. ${abstainReason}`
  } else {
    const hasWarn =
      sentinels.archGuard.status === 'WARN' ||
      sentinels.securityWatch.status === 'WARN' ||
      sentinels.snippetMaster.status === 'WARN'
    verdict = hasWarn ? 'WARN' : 'PASS'
    const normScore = Math.max(0, Math.min(1, bestScore))
    const edgeBonus = Math.min(0.18, edges.length * 0.045)
    confidence = Number(Math.min(0.98, Math.max(0.35, coverage * 0.45 + normScore * 0.35 + edgeBonus)).toFixed(2))
    answer = buildGroundedAnswer(nodes, edges, sentinels)
  }

  const latencyMs = Math.max(1, Date.now() - startedAt)
  const runId = await logGraphRun(sql, {
    tenantId,
    apiKeyId: input.apiKeyId ?? null,
    queryHash,
    mode,
    hops: hopsUsed,
    verdict,
    latencyMs,
    trace: {
      nodeCount: nodes.length,
      edgeCount: edges.length,
      matchedTokens,
      missingTokens,
      coverage: Number(coverage.toFixed(2)),
      bestAnchorMatches,
      degradedFallback,
      statementTimeoutMs: STATEMENT_TIMEOUT_MS,
      ...(input.apiKeySource ? { apiKeySource: input.apiKeySource } : {})
    }
  })

  const response: GraphRagQueryResponse = {
    runId,
    verdict,
    confidence,
    answer,
    ...(abstainReason ? { abstainReason } : {}),
    matchedTokens,
    missingTokens,
    citations: mustAbstain
      ? []
      : nodes.slice(0, 12).map((n) => ({
          nodeKey: n.external_key,
          kind: n.node_type,
          label: sanitizePublicTerminology(redactSecrets(n.label)),
          ...(n.ref_path ? { refPath: n.ref_path } : {}),
          sha256: n.vault_sha256,
          hop: Number(n.hop || 0),
          score: Number(n.relevance_score || 0)
        })),
    evidencePath: mustAbstain
      ? []
      : edges.slice(0, 16).map((e) => ({
          from: e.from,
          relation: e.relation,
          to: e.to,
          weight: Number(e.weight || 0),
          ...(e.vault_sha256 ? { sha256: e.vault_sha256 } : {})
        })),
    sentinels,
    hopsUsed,
    degradedFallback,
    cached: false,
    latencyMs
  }

  if (tenantId === DEFAULT_TENANT && !degradedFallback) {
    setInCache(cacheKey, response)
  }

  return response
}