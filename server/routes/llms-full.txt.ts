// server/routes/llms-full.txt.ts
import { defineEventHandler, setResponseHeaders } from 'h3'
import {
  DKP_CANONICAL_ORIGIN,
  DKP_STATIC_ROUTES,
  fetchIndexableDkpContent
} from '~~/server/utils/dkpSeoEngine'

export default defineEventHandler(async (event) => {
  setResponseHeaders(event, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Cache-Control': 'public, max-age=300, s-maxage=600',
    'X-DKP-Kernel': 'v2.8.0-PURE-SQL-NEXT'
  })

  const { posts, nodes, threads } = await fetchIndexableDkpContent()
  const mcpEnabled = String(process.env.DKP_MCP_ENABLED || 'false').toLowerCase() === 'true'
  const nowIso = new Date().toISOString()

  const sections: string[] = [
    '# DevKernelPulse (DKP) — Complete Technical Corpus & Knowledge Base (v2.8.0-PURE-SQL-NEXT / Packages v2.8.2)',
    `Generated at: ${nowIso}`,
    `Canonical URL: ${DKP_CANONICAL_ORIGIN}`,
    '',
    '================================================================================',
    '1. SYSTEM ARCHITECTURE & CORE CAPABILITIES (v2.8.0-PURE-SQL-NEXT)',
    '================================================================================',
    '- **Runtime & Framework**: Nuxt 4 + Nitro Server Engine deployato su Google Cloud Run (managed container, zero legacy ORM).',
    '- **Database Layer**: Neon Serverless PostgreSQL interrogato esclusivamente tramite query SQL parametriche pure (`Pure-SQL v2.8`), con schema auto-migrativo idempotente.',
    '- **AI Trinity Gateway & OpenUI Studio**: Orchestrazione multi-modello via OpenRouter (DKP-Flash, DKP-Coder, DKP-Pro) con generazione UI interattiva in tempo reale e API Key metering (`dkp_live_`).',
    '- **Pulse Sentinel SAST**: Motore di analisi statica della sicurezza e firewall AI con output JSON deterministico (`strict: true`).',
    '- **Proof of Code Vault & Blockchain Ledger**: Notarizzazione SHA-256 concatenata e Merkle Root verificabile pubblicamente per articoli tecnici, snippet e thread del forum.',
    '- **DKP Self-Serve Ads & Affiliate Network**: Motore ibrido Click + Impressioni con rotazione equa su nodi, feed e sidebar.',
    '- **Scope note**: Questo file elenca il corpus dinamico pubblico (blog, nodi pubblici, thread pubblici). Per il catalogo completo delle pagine statiche e docs vedi `/llms.txt` e `/sitemap.xml`.',
    '',
    '### Packages & CLI (Open-Core MIT, v2.8.2)',
    '- **SDK (`@devkernelpulse/sdk@2.8.2`, MIT)**: `npm install @devkernelpulse/sdk@latest` — client TypeScript/Node.js per Sentinel, Vault, Blog, AI e OpenUI.',
    '- **CLI & MCP Proxy (`@devkernelpulse/cli@2.8.2`, MIT, Node >= 18.0.0)**: `npm install -g @devkernelpulse/cli@latest` — binari `dkp` (`status`, `scan`, `notarize <file> [--publish]`) e `dkp-mcp` (proxy stdio hardened verso `/api/mcp`).',
    '- **Guardrail CLI**: HTTPS obbligatorio (localhost/host custom solo con flag espliciti), redirect `3xx` rifiutati, override di host/flag bloccati da `.env` locale.',
    '- **Env `dkp`**: `DKP_BASE_URL`, `DKP_ALLOW_LOCALHOST`, `DKP_ALLOW_CUSTOM_HOST`, `DKP_TIMEOUT_MS`, `DKP_LIVE_API_KEY`, `DKP_API_KEY`.',
    '- **Env `dkp-mcp`**: `DKP_API_KEY`, `DKP_MCP_URL`, `DKP_MCP_ALLOW_LOCALHOST`, `DKP_MCP_ALLOW_CUSTOM_HOST`, `DKP_MCP_TIMEOUT_MS`.',
    '- **Repository & Release**: https://github.com/alexdpl/devkernelpulse (`v2.8.2`).'
  ]

  if (mcpEnabled) {
    sections.push(
      '',
      '### MCP Server (Read-Only on Vault & Public Corpus)',
      `- Remote Endpoint: ${DKP_CANONICAL_ORIGIN}/api/mcp (POST JSON-RPC 2.0, requires \`Authorization: Bearer dkp_live_...\`)`,
      '- Supported Protocol Revisions: `2026-07-28` (`server/discover` + Streamable HTTP headers `MCP-Protocol-Version`, `Mcp-Method`, `Mcp-Name`) and legacy `2025-11-25` (`initialize` handshake)',
      '- Tools: `sentinel_scan_code` (SAST read-only; if `useAi=true`, sends up to 6,000 chars to OpenRouter), `sentinel_graphrag_audit` (read-only on public corpus `dkp_public`; writes execution telemetry to `dkp_graph_runs`)',
      '- Local stdio proxy: `npx -y -p @devkernelpulse/cli dkp-mcp`'
    )
  }

  sections.push(
    '',
    '### Documentation & Tools Index',
    ...DKP_STATIC_ROUTES
      .filter((r) => r.category === 'docs' || r.category === 'tools')
      .map((r) => `- [${r.title}](${DKP_CANONICAL_ORIGIN}${r.path})`),
    '',
    '================================================================================',
    `2. ENGINEERING BLOG ARTICLES (${posts.length} pubblicati)`,
    '================================================================================'
  )

  if (posts.length === 0) {
    sections.push('Nessun articolo pubblicato trovato al momento.')
  } else {
    for (const post of posts) {
      sections.push(
        `### ${post.title}`,
        `- URL: ${post.url}`,
        `- Autore: ${post.author}`,
        `- Categoria: ${post.category}`,
        `- Aggiornato: ${post.updatedAt}`,
        ...(post.notarizationHash ? [`- Proof of Code SHA-256: ${post.notarizationHash}`] : []),
        `- Sommario: ${post.description}`,
        ''
      )
    }
  }

  sections.push(
    '================================================================================',
    `3. COMMUNITY NODES (${nodes.length} attivi)`,
    '================================================================================'
  )

  for (const node of nodes) {
    sections.push(`- **${node.title}** (${node.url}): ${node.description}`)
  }

  sections.push(
    '',
    '================================================================================',
    `4. FORUM DISCUSSIONS & TECHNICAL THREADS (${threads.length} indicizzati)`,
    '================================================================================'
  )

  for (const thread of threads.slice(0, 150)) {
    sections.push(
      `### ${thread.title}`,
      `- URL: ${thread.url}`,
      `- Nodo: ${thread.category} | Autore: ${thread.author} | Data: ${thread.updatedAt}`,
      ...(thread.notarizationHash ? [`- Proof of Code SHA-256: ${thread.notarizationHash}`] : []),
      `- Estratto: ${thread.description}`,
      ''
    )
  }

  return sections.join('\n')
})