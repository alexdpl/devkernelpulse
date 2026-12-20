// scripts/seed-graphrag.mjs
// Batch Pure SQL seeder for Sentinel GraphRAG (dkp_public)
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { neon } from '@neondatabase/serverless'

const TENANT_ID = 'dkp_public'

function loadEnvIfMissing() {
  const candidates = ['.env', '.env.local']
  for (const file of candidates) {
    const full = path.join(process.cwd(), file)
    if (!fs.existsSync(full)) continue
    const lines = fs.readFileSync(full, 'utf8').split(/\r?\n/)
    for (const line of lines) {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/)
      if (!m) continue
      const key = m[1]
      if (process.env[key]) continue
      let val = m[2].trim()
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1)
      }
      process.env[key] = val
    }
  }
}

const SECRET_PATTERNS = [
  { re: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, rep: '[REDACTED_PRIVATE_KEY]' },
  { re: /\bdkp_live_[A-Za-z0-9_-]{8,}\b/g, rep: 'dkp_live_[REDACTED]' },
  { re: /\bsk-[A-Za-z0-9_-]{16,}\b/g, rep: 'sk-[REDACTED]' },
  { re: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{16,}\b/g, rep: '[REDACTED_GH_TOKEN]' },
  { re: /\bAKIA[0-9A-Z]{16}\b/g, rep: '[REDACTED_AWS_KEY]' },
  { re: /postgres(?:ql)?:\/\/[^\s"'`]+/gi, rep: 'postgresql://[REDACTED]' },
  { re: /Bearer\s+[A-Za-z0-9._~+/=-]{16,}/gi, rep: 'Bearer [REDACTED]' },
  { re: /\b([A-Z0-9_]*(?:SECRET|TOKEN|PASSWORD|API_KEY|PRIVATE_KEY)[A-Z0-9_]*)\s*[:=]\s*["']?[^\s"',;}]{6,}["']?/gi, rep: '$1=[REDACTED]' }
]

function sanitizeCategory(cat) {
  if (!cat) return null
  const s = redact(String(cat))
  if (/8\.\s*blockchain,\s*web3\s*&\s*defi/i.test(s)) return '8. Distributed Ledger, Web3 & DeFi'
  return sanitizePublicTerminology(s)
}

function sanitizePublicTerminology(input) {
  if (!input) return ''
  return String(input)
    .replace(/\bblockchain\s+vault\s+ledger\b/gi, 'Verifiable Hash-Chained Vault Ledger')
    .replace(/(^|[\s'’])in\s+blockchain(?=$|[\s.,;:!?)]+)/gi, '$1su Verifiable Hash-Chained Ledger')
    .replace(/\bblockchain\b/gi, 'Verifiable Hash-Chained Ledger')
    .replace(/\bmainnet\b/gi, 'Audit Ledger')
    .replace(/\bon-chain\b/gi, 'verificato con hash SHA-256')
}

function redact(input) {
  if (!input) return ''
  let out = String(input)
  for (const { re, rep } of SECRET_PATTERNS) out = out.replace(re, rep)
  return out
}

function canonicalJson(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return '[' + value.map(canonicalJson).join(',') + ']'
  const keys = Object.keys(value).sort()
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonicalJson(value[k])).join(',') + '}'
}

function sha256(str) {
  return crypto.createHash('sha256').update(str, 'utf8').digest('hex')
}

function nodeHash(nodeType, externalKey, metadata = {}) {
  return sha256(`${nodeType}:${externalKey}:${canonicalJson(metadata)}`)
}

function edgeHash(sourceKey, relationType, targetKey, evidence = {}) {
  return sha256(`${sourceKey}:${relationType}:${targetKey}:${canonicalJson(evidence)}`)
}

function isHex64(v) {
  return typeof v === 'string' && /^[a-f0-9]{64}$/i.test(v)
}

function rowsOf(res) {
  return Array.isArray(res) ? res : (res?.rows || [])
}

function buildCoreGraph() {
  const nodes = [
    // ARCH_RULE / POLICY
    { node_type: 'ARCH_RULE', external_key: 'RULE-HTTPONLY-SESSION', label: 'Autenticazione solo cookie HttpOnly dkp_session; vietato dkp_token leggibile da JS o token in localStorage', ref_path: 'server/utils/session.ts', metadata: { domain: 'auth', version: '2.8.0' } },
    { node_type: 'ARCH_RULE', external_key: 'RULE-SERVER-RBAC', label: 'Controllo RBAC ruoli staff e admin sempre verificato lato server via /api/auth/me (Zero-Trust)', ref_path: 'app/middleware/admin-only.ts', metadata: { domain: 'rbac', version: '2.8.0' } },
    { node_type: 'ARCH_RULE', external_key: 'RULE-LEAST-PRIVILEGE-API', label: 'Chiavi API dkp_live_* con default FREE fail-closed; upgrade PRO/ENTERPRISE solo da tabella licenses active', ref_path: 'server/api/user/keys/generate.post.ts', metadata: { domain: 'api-keys', version: '2.8.0' } },
    { node_type: 'ARCH_RULE', external_key: 'RULE-PURE-SQL-PARAM', label: 'Query SQL parametrizzate obbligatorie Pure SQL su Neon PostgreSQL contro SQL injection (CWE-89)', ref_path: 'server/utils/db.ts', metadata: { domain: 'database', version: '2.8.0' } },
    { node_type: 'ARCH_RULE', external_key: 'RULE-HEADER-ONLY-APIKEY', label: 'Chiavi API accettate solo via header X-API-Key o Authorization Bearer; vietato ?apiKey= in query string', ref_path: 'server/middleware/apiGateway.ts', metadata: { domain: 'gateway', version: '2.8.0' } },
    { node_type: 'ARCH_RULE', external_key: 'RULE-SINGLE-SCRYPT', label: 'Singola verifica crittografica scrypt per richiesta /api/v1/* lungo la catena middleware con quote atomiche', ref_path: 'server/middleware/apiGateway.ts', metadata: { domain: 'performance', version: '2.8.0' } },
    { node_type: 'ARCH_RULE', external_key: 'RULE-COOKIELESS-TELEMETRY', label: 'Telemetria funnel cookieless (zero Set-Cookie, zero PII) compatibile con cache edge Cloudflare', ref_path: 'server/utils/dkpFunnel.ts', metadata: { domain: 'privacy', version: '2.8.0' } },
    { node_type: 'ARCH_RULE', external_key: 'RULE-GRAPHRAG-ABSTAIN', label: 'Gate anti-allucinazione ABSTAIN se prove insufficienti; redazione segreti prima dell indicizzazione', ref_path: 'server/utils/dkpGraphRag.ts', metadata: { domain: 'graphrag', version: '2.8.0' } },
    { node_type: 'ARCH_RULE', external_key: 'RULE-VAULT-SHA256-GATE', label: 'Nessun arco MITIGATES promosso a weight >= 0.8 senza firma crittografica vault_sha256 valida', ref_path: 'server/utils/vaultCrypto.ts', metadata: { domain: 'vault', version: '2.8.0' } },

    // CWE
    { node_type: 'CWE', external_key: 'CWE-89', label: 'SQL Injection: comandi SQL non parametrizzati costruiti da input utente non fidato', ref_path: null, metadata: { severity: 'critical' } },
    { node_type: 'CWE', external_key: 'CWE-79', label: 'Cross-Site Scripting (XSS) con furto sessione da document.cookie o localStorage', ref_path: null, metadata: { severity: 'high' } },
    { node_type: 'CWE', external_key: 'CWE-269', label: 'Privilege Escalation: assegnazione tier API o privilegi admin superiori al consentito', ref_path: null, metadata: { severity: 'critical' } },
    { node_type: 'CWE', external_key: 'CWE-598', label: 'Information Exposure tramite API key o token passati in chiaro nella query string URL', ref_path: null, metadata: { severity: 'medium' } },
    { node_type: 'CWE', external_key: 'CWE-863', label: 'Incorrect Authorization: verifica RBAC eseguita solo lato client anziche server-side', ref_path: null, metadata: { severity: 'critical' } },

    // FILE
    { node_type: 'FILE', external_key: 'FILE:server/utils/session.ts', label: 'Sessione HttpOnly dkp_session con SameSite Lax, Secure e revoca cookie legacy dkp_token', ref_path: 'server/utils/session.ts', metadata: { layer: 'auth' } },
    { node_type: 'FILE', external_key: 'FILE:app/composables/useAuthCore.ts', label: 'Composable autenticazione client con credentials include e rimozione dkp_auth_token da localStorage', ref_path: 'app/composables/useAuthCore.ts', metadata: { layer: 'client-auth' } },
    { node_type: 'FILE', external_key: 'FILE:app/middleware/admin-only.ts', label: 'Guardia RBAC pannello admin senza parseClientToken; convalida staff via /api/auth/me', ref_path: 'app/middleware/admin-only.ts', metadata: { layer: 'rbac' } },
    { node_type: 'FILE', external_key: 'FILE:server/api/user/keys/generate.post.ts', label: 'Generatore chiavi API con controllo isServerSuperAdmin e default FREE fail-closed', ref_path: 'server/api/user/keys/generate.post.ts', metadata: { layer: 'api-keys' } },
    { node_type: 'FILE', external_key: 'FILE:server/utils/verifyDkpApiKey.ts', label: 'Verifica scrypt chiavi dkp_live_* con fallback ruolo FREE', ref_path: 'server/utils/verifyDkpApiKey.ts', metadata: { layer: 'api-keys' } },
    { node_type: 'FILE', external_key: 'FILE:server/middleware/apiGateway.ts', label: 'Gateway API /api/v1/* header-only, 1x scrypt, quote atomiche UPDATE RETURNING', ref_path: 'server/middleware/apiGateway.ts', metadata: { layer: 'gateway' } },
    { node_type: 'FILE', external_key: 'FILE:server/middleware/rateLimit.ts', label: 'Rate limit HTTP con skip doppio controllo per chiavi gia autenticate dal Gateway', ref_path: 'server/middleware/rateLimit.ts', metadata: { layer: 'gateway' } },
    { node_type: 'FILE', external_key: 'FILE:server/utils/dkpFunnel.ts', label: 'Funnel tracking cookieless su dkp_funnel_events con filtro scanner e zero PII', ref_path: 'server/utils/dkpFunnel.ts', metadata: { layer: 'telemetry' } },
    { node_type: 'FILE', external_key: 'FILE:server/utils/dkpGraphRag.ts', label: 'Motore Sentinel GraphRAG (PulseGraph Engine) Pure SQL multi-tenant con ABSTAIN e Sentinelle', ref_path: 'server/utils/dkpGraphRag.ts', metadata: { layer: 'graphrag' } },
    { node_type: 'FILE', external_key: 'FILE:server/utils/vaultCrypto.ts', label: 'Generatore hash crittografici SHA-256 per certificati Proof-of-Code Vault', ref_path: 'server/utils/vaultCrypto.ts', metadata: { layer: 'vault' } },
    { node_type: 'FILE', external_key: 'FILE:server/api/vault/keys.ts', label: 'Endpoint Vault keys protetto da verifica sessione reale', ref_path: 'server/api/vault/keys.ts', metadata: { layer: 'vault' } },
    { node_type: 'FILE', external_key: 'FILE:app/components/DkpLayout.vue', label: 'Sidebar con 5 Sentinelle attive incluso @sentinel_archguard e SEO pagina rispettato', ref_path: 'app/components/DkpLayout.vue', metadata: { layer: 'ui' } },

    // ENDPOINT
    { node_type: 'ENDPOINT', external_key: 'EP:/api/auth/me', label: 'Verifica sessione HttpOnly lato server e restituzione profilo RBAC corrente', ref_path: 'server/api/auth/me.get.ts', metadata: { auth: 'session' } },
    { node_type: 'ENDPOINT', external_key: 'EP:/api/v1/graphrag/query', label: 'API commerciale Sentinel GraphRAG dietro API Gateway 1x scrypt, Cache-Control no-store', ref_path: 'server/api/v1/graphrag/query.post.ts', metadata: { auth: 'api_key' } },
    { node_type: 'ENDPOINT', external_key: 'EP:/api/tools/graphrag', label: 'Demo pubblica read-only Sentinel GraphRAG su grafo dkp_public con maxHops 1', ref_path: 'server/api/tools/graphrag.post.ts', metadata: { auth: 'public-rate-limited' } },
    { node_type: 'ENDPOINT', external_key: 'EP:/api/user/keys/generate', label: 'Emissione chiave API dkp_live_* con tier FREE di default e verifica licenze active', ref_path: 'server/api/user/keys/generate.post.ts', metadata: { auth: 'session' } }
  ]

  const edges = [
    // Mitigazioni CWE firmate SHA-256 (weight >= 0.8)
    ['RULE-PURE-SQL-PARAM', 'MITIGATES', 'CWE-89', 0.96, { check: 'parameterized-sql-only' }],
    ['RULE-HTTPONLY-SESSION', 'MITIGATES', 'CWE-79', 0.95, { check: 'httponly-cookie-only' }],
    ['RULE-SERVER-RBAC', 'MITIGATES', 'CWE-863', 0.94, { check: 'server-verified-rbac' }],
    ['RULE-LEAST-PRIVILEGE-API', 'MITIGATES', 'CWE-269', 0.95, { check: 'free-default-fail-closed' }],
    ['RULE-HEADER-ONLY-APIKEY', 'MITIGATES', 'CWE-598', 0.93, { check: 'no-apikey-querystring' }],
    ['FILE:server/utils/session.ts', 'MITIGATES', 'CWE-79', 0.92, { cookie: 'dkp_session' }],
    ['FILE:app/middleware/admin-only.ts', 'MITIGATES', 'CWE-863', 0.92, { verifiedVia: '/api/auth/me' }],
    ['FILE:server/api/user/keys/generate.post.ts', 'MITIGATES', 'CWE-269', 0.93, { defaultTier: 'FREE' }],
    ['FILE:server/middleware/apiGateway.ts', 'MITIGATES', 'CWE-598', 0.92, { headerOnly: true }],

    // Protezioni & dipendenze architetturali
    ['FILE:server/utils/session.ts', 'PROTECTS', 'EP:/api/auth/me', 0.95, { mechanism: 'dkp_session HttpOnly' }],
    ['FILE:app/composables/useAuthCore.ts', 'CALLS', 'EP:/api/auth/me', 0.90, { credentials: 'include' }],
    ['FILE:app/middleware/admin-only.ts', 'CALLS', 'EP:/api/auth/me', 0.95, { serverCheck: true }],
    ['FILE:app/middleware/admin-only.ts', 'DEPENDS_ON', 'RULE-SERVER-RBAC', 0.94, {}],
    ['FILE:server/utils/session.ts', 'DEPENDS_ON', 'RULE-HTTPONLY-SESSION', 0.96, {}],
    ['FILE:server/api/vault/keys.ts', 'DEPENDS_ON', 'FILE:server/utils/session.ts', 0.90, {}],
    ['FILE:server/api/user/keys/generate.post.ts', 'DEPENDS_ON', 'RULE-LEAST-PRIVILEGE-API', 0.95, {}],
    ['FILE:server/api/user/keys/generate.post.ts', 'PROTECTS', 'EP:/api/user/keys/generate', 0.92, {}],
    ['FILE:server/utils/verifyDkpApiKey.ts', 'DEPENDS_ON', 'RULE-LEAST-PRIVILEGE-API', 0.90, { fallback: 'FREE' }],
    ['FILE:server/middleware/apiGateway.ts', 'DEPENDS_ON', 'FILE:server/utils/verifyDkpApiKey.ts', 0.95, { scryptCalls: 1 }],
    ['FILE:server/middleware/apiGateway.ts', 'DEPENDS_ON', 'RULE-SINGLE-SCRYPT', 0.94, {}],
    ['FILE:server/middleware/apiGateway.ts', 'DEPENDS_ON', 'RULE-HEADER-ONLY-APIKEY', 0.94, {}],
    ['FILE:server/middleware/rateLimit.ts', 'DEPENDS_ON', 'FILE:server/middleware/apiGateway.ts', 0.88, { skipsVerified: true }],
    ['FILE:server/middleware/apiGateway.ts', 'PROTECTS', 'EP:/api/v1/graphrag/query', 0.96, { cacheControl: 'no-store' }],
    ['FILE:server/utils/dkpGraphRag.ts', 'DEPENDS_ON', 'RULE-GRAPHRAG-ABSTAIN', 0.95, {}],
    ['FILE:server/utils/dkpGraphRag.ts', 'DEPENDS_ON', 'RULE-PURE-SQL-PARAM', 0.95, {}],
    ['FILE:server/utils/dkpGraphRag.ts', 'DEPENDS_ON', 'RULE-VAULT-SHA256-GATE', 0.93, {}],
    ['FILE:server/utils/vaultCrypto.ts', 'PROTECTS', 'RULE-VAULT-SHA256-GATE', 0.92, {}],
    ['EP:/api/v1/graphrag/query', 'CALLS', 'FILE:server/utils/dkpGraphRag.ts', 0.97, {}],
    ['EP:/api/tools/graphrag', 'CALLS', 'FILE:server/utils/dkpGraphRag.ts', 0.94, { maxHops: 1 }],
    ['FILE:server/utils/dkpFunnel.ts', 'DEPENDS_ON', 'RULE-COOKIELESS-TELEMETRY', 0.95, {}],
    ['FILE:app/components/DkpLayout.vue', 'DOCUMENTS', 'RULE-SERVER-RBAC', 0.72, { sentinels: 5 }]
  ]

  return { nodes, edges }
}

function normalizeNode(raw) {
  const metadata = raw.metadata || {}
  const cleanLabel = sanitizePublicTerminology(redact(String(raw.label || raw.external_key))).slice(0, 400)
  const cleanRef = raw.ref_path ? redact(String(raw.ref_path)).slice(0, 400) : null
  const sha = isHex64(raw.vault_sha256) ? raw.vault_sha256.toLowerCase() : nodeHash(raw.node_type, raw.external_key, metadata)
  return {
    tenant_id: TENANT_ID,
    node_type: String(raw.node_type).slice(0, 50),
    external_key: String(raw.external_key).slice(0, 255),
    label: cleanLabel,
    ref_path: cleanRef,
    metadata,
    vault_sha256: sha
  }
}

async function main() {
  loadEnvIfMissing()
  const dbUrl = (process.env.DATABASE_URL || process.env.NUXT_DATABASE_URL || process.env.NEON_DATABASE_URL || '').trim()
  if (!dbUrl) {
    console.error('ERRORE: DATABASE_URL non trovata in env o .env')
    process.exit(1)
  }

  const sql = neon(dbUrl)
  const { nodes: rawNodes, edges: rawEdges } = buildCoreGraph()
  const nodeMap = new Map()
  const edgeList = [...rawEdges]

  for (const n of rawNodes) nodeMap.set(n.external_key, normalizeNode(n))

  // 1. Ingest sentinel_role_permissions reali
  try {
    const perms = rowsOf(await sql`
      SELECT role_key, bot_username, display_name, specialty,
             can_inspect_architecture, can_audit_vault, can_modify_core_db, is_enabled
      FROM sentinel_role_permissions
      ORDER BY role_key ASC
    `)
    for (const p of perms) {
      const key = `SENTINEL:${p.role_key}`
      nodeMap.set(key, normalizeNode({
        node_type: 'POLICY',
        external_key: key,
        label: `Sentinella ${p.display_name || p.bot_username} (@${p.bot_username}): ${p.specialty || 'RBAC Sentinel'} (can_modify_core_db=${Boolean(p.can_modify_core_db)})`,
        ref_path: 'sentinel_role_permissions',
        metadata: {
          botUsername: p.bot_username,
          canInspectArchitecture: Boolean(p.can_inspect_architecture),
          canAuditVault: Boolean(p.can_audit_vault),
          canModifyCoreDb: Boolean(p.can_modify_core_db),
          isEnabled: Boolean(p.is_enabled)
        }
      }))
      edgeList.push([key, 'DEPENDS_ON', 'RULE-SERVER-RBAC', 0.88, { source: 'sentinel_role_permissions' }])
      if (p.can_audit_vault) {
        edgeList.push([key, 'PROTECTS', 'RULE-VAULT-SHA256-GATE', 0.86, { source: 'sentinel_role_permissions' }])
      }
    }
    console.log(`[INFO] sentinel_role_permissions lette: ${perms.length}`)
  } catch (e) {
    console.warn('[WARN] skip sentinel_role_permissions:', e.message)
  }

  // 2. Ingest nodes reali (forum tree)
  try {
    const dkpNodes = rowsOf(await sql`
      SELECT id, name, slug, description, category, parent_id
      FROM nodes
      WHERE slug IS NOT NULL AND slug <> ''
      ORDER BY id ASC
      LIMIT 150
    `)
    const idToSlug = new Map()
    for (const n of dkpNodes) idToSlug.set(String(n.id), `NODE:${n.slug}`)
    for (const n of dkpNodes) {
      const key = `NODE:${n.slug}`
      nodeMap.set(key, normalizeNode({
        node_type: 'DOC',
        external_key: key,
        label: `Nodo ${n.name}${n.description ? ' - ' + n.description : ''}`,
        ref_path: `/nodes/n/${n.slug}`,
        metadata: { category: n.slug === 'proof-of-code-vault' ? 'Proof-of-Code Audit Ledger' : sanitizeCategory(n.category) }
      }))
      if (n.parent_id && idToSlug.has(String(n.parent_id))) {
        edgeList.push([key, 'DEPENDS_ON', idToSlug.get(String(n.parent_id)), 0.65, { relation: 'parent_node' }])
      }
    }
    console.log(`[INFO] nodes letti: ${dkpNodes.length}`)
  } catch (e) {
    console.warn('[WARN] skip nodes:', e.message)
  }

  // 3. Ingest blog_posts reali pubblicati
  try {
    const posts = rowsOf(await sql`
      SELECT slug, title, excerpt, subtitle, COALESCE(stack::text, '') AS stack_txt,
             COALESCE(tags::text, '') AS tags_txt, vault_hash, is_verified
      FROM blog_posts
      WHERE slug IS NOT NULL AND slug <> ''
        AND UPPER(COALESCE(status, 'PUBLISHED')) = 'PUBLISHED'
      ORDER BY COALESCE(updated_at, created_at) DESC
      LIMIT 100
    `)
    const topicRules = [
      { re: /\b(httponly|dkp_session|session|xss)\b/i, target: 'RULE-HTTPONLY-SESSION' },
      { re: /\b(rbac|admin-only|ruoli|permessi)\b/i, target: 'RULE-SERVER-RBAC' },
      { re: /\b(pure\s*sql|sql\s*injection|cwe-89)\b/i, target: 'RULE-PURE-SQL-PARAM' },
      { re: /\b(scrypt|api\s*gateway|dkp_live)\b/i, target: 'RULE-SINGLE-SCRYPT' },
      { re: /\b(cookieless|funnel|cloudflare)\b/i, target: 'RULE-COOKIELESS-TELEMETRY' },
      { re: /\b(vault|sha-256|notarizz)\b/i, target: 'RULE-VAULT-SHA256-GATE' },
      { re: /\b(graphrag|abstain|evidence\s*path)\b/i, target: 'RULE-GRAPHRAG-ABSTAIN' }
    ]
    for (const p of posts) {
      const key = `BLOG:${p.slug}`
      const summary = [p.title, p.subtitle || p.excerpt].filter(Boolean).join(' - ')
      nodeMap.set(key, normalizeNode({
        node_type: 'POST',
        external_key: key,
        label: summary,
        ref_path: `/blog/${p.slug}`,
        metadata: { verified: Boolean(p.is_verified), stack: sanitizePublicTerminology(redact(p.stack_txt)).slice(0, 140), tags: sanitizePublicTerminology(redact(p.tags_txt)).slice(0, 160) },
        vault_sha256: p.vault_hash
      }))
      const text = `${p.title} ${p.subtitle || ''} ${p.excerpt || ''} ${p.tags_txt}`
      for (const tr of topicRules) {
        if (tr.re.test(text)) edgeList.push([key, 'DOCUMENTS', tr.target, 0.75, { source: 'blog_posts' }])
      }
    }
    console.log(`[INFO] blog_posts letti: ${posts.length}`)
  } catch (e) {
    console.warn('[WARN] skip blog_posts:', e.message)
  }

  // 4. Optional .bemyagent/docs/03-code-map.md
  const codeMapPath = path.join(process.cwd(), '.bemyagent', 'docs', '03-code-map.md')
  if (fs.existsSync(codeMapPath)) {
    const raw = redact(fs.readFileSync(codeMapPath, 'utf8')).slice(0, 4000)
    const key = 'DOC:bemyagent-code-map'
    nodeMap.set(key, normalizeNode({
      node_type: 'DOC',
      external_key: key,
      label: 'BEMYAGENT 03-code-map: critical paths server/utils, apiGateway e DB tables Pure SQL',
      ref_path: '.bemyagent/docs/03-code-map.md',
      metadata: { excerptSha256: sha256(raw) }
    }))
    edgeList.push([key, 'DOCUMENTS', 'RULE-PURE-SQL-PARAM', 0.78, { file: '03-code-map.md' }])
  }

  const allNodes = Array.from(nodeMap.values())

  // Batch upsert nodes in 1 query atomica
  const upsertedNodes = rowsOf(await sql`
    INSERT INTO dkp_graph_nodes (tenant_id, node_type, external_key, label, ref_path, metadata, vault_sha256, updated_at)
    SELECT r.tenant_id, r.node_type, r.external_key, r.label, r.ref_path,
           COALESCE(r.metadata, '{}'::jsonb), r.vault_sha256, NOW()
    FROM jsonb_to_recordset(${JSON.stringify(allNodes)}::jsonb) AS r(
      tenant_id text, node_type text, external_key text, label text,
      ref_path text, metadata jsonb, vault_sha256 text
    )
    ON CONFLICT (tenant_id, node_type, external_key) DO UPDATE SET
      label = EXCLUDED.label,
      ref_path = EXCLUDED.ref_path,
      metadata = EXCLUDED.metadata,
      vault_sha256 = EXCLUDED.vault_sha256,
      updated_at = NOW()
    RETURNING id, external_key;
  `)

  const keyToId = new Map()
  for (const r of upsertedNodes) keyToId.set(r.external_key, r.id)

  // Prepare batch edges (deduped)
  const edgeDedup = new Map()
  for (const [srcKey, rel, dstKey, weight, evidence] of edgeList) {
    const srcId = keyToId.get(srcKey)
    const dstId = keyToId.get(dstKey)
    if (!srcId || !dstId || srcId === dstId) continue
    const dk = `${srcId}|${dstId}|${rel}`
    if (edgeDedup.has(dk)) continue
    const cleanEvidence = evidence && typeof evidence === 'object' ? evidence : {}
    edgeDedup.set(dk, {
      tenant_id: TENANT_ID,
      source_id: srcId,
      target_id: dstId,
      relation_type: rel,
      weight: Math.max(0, Math.min(1, Number(weight) || 0.5)),
      evidence: cleanEvidence,
      vault_sha256: edgeHash(srcKey, rel, dstKey, cleanEvidence)
    })
  }
  const allEdges = Array.from(edgeDedup.values())

  let edgesCount = 0
  if (allEdges.length > 0) {
    const upEdges = rowsOf(await sql`
      INSERT INTO dkp_graph_edges (tenant_id, source_id, target_id, relation_type, weight, evidence, vault_sha256)
      SELECT r.tenant_id, r.source_id::uuid, r.target_id::uuid, r.relation_type, r.weight::real,
             COALESCE(r.evidence, '{}'::jsonb), r.vault_sha256
      FROM jsonb_to_recordset(${JSON.stringify(allEdges)}::jsonb) AS r(
        tenant_id text, source_id text, target_id text, relation_type text,
        weight double precision, evidence jsonb, vault_sha256 text
      )
      ON CONFLICT (tenant_id, source_id, target_id, relation_type) DO UPDATE SET
        weight = EXCLUDED.weight,
        evidence = EXCLUDED.evidence,
        vault_sha256 = EXCLUDED.vault_sha256
      RETURNING id;
    `)
    edgesCount = upEdges.length
  }

  console.log(`[DONE] Sentinel GraphRAG seed completato su ${TENANT_ID}: ${upsertedNodes.length} nodi, ${edgesCount} archi.`)
}

main().catch((err) => {
  console.error('[SEED ERROR]', err?.message || err)
  process.exit(1)
})