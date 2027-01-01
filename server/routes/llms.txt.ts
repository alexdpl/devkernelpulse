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

  const { posts, nodes } = await fetchIndexableDkpContent()
  const mcpEnabled = String(process.env.DKP_MCP_ENABLED || 'false').toLowerCase() === 'true'

  const docsRoutes = DKP_STATIC_ROUTES.filter((r) => r.category === 'docs')
  const toolsRoutes = DKP_STATIC_ROUTES.filter((r) => r.category === 'tools')
  const coreRoutes = DKP_STATIC_ROUTES.filter((r) => r.category === 'core' || r.category === 'community')

  const lines: string[] = [
    '# DevKernelPulse (DKP)',
    '',
    '> Community developer e piattaforma SaaS costruita su Nuxt 4, Neon PostgreSQL Pure SQL, OpenRouter Trinity AI Gateway, Pulse Sentinel SAST e Verifiable Hash-Chained Audit Ledger (SHA-256).',
    '',
    `- Full Context: ${DKP_CANONICAL_ORIGIN}/llms-full.txt`,
    `- Knowledge Graph: ${DKP_CANONICAL_ORIGIN}/ai-knowledge.json`,
    `- Sitemap: ${DKP_CANONICAL_ORIGIN}/sitemap.xml`,
    `- RSS: ${DKP_CANONICAL_ORIGIN}/rss.xml`,
    '',
    '## Packages & CLI (Open-Core MIT, v2.8.2)',
    '- SDK (MIT): `@devkernelpulse/sdk@2.8.2` (`npm install @devkernelpulse/sdk@latest`) — TypeScript/Node.js client for API, Sentinel, Vault, Blog & OpenUI',
    '- CLI & MCP Proxy (MIT): `@devkernelpulse/cli@2.8.2` (`npm install -g @devkernelpulse/cli@latest`, Node >= 18.0.0) — exposes `dkp` (`status`, `scan`, `notarize <file> [--publish]`) and hardened stdio proxy `dkp-mcp`',
    '- Repository & Release: https://github.com/alexdpl/devkernelpulse (tag `v2.8.2`)',
    '',
    '## Core & Community',
    ...coreRoutes.map((r) => `- [${r.title}](${DKP_CANONICAL_ORIGIN}${r.path || '/'})`),
    '',
    '## Docs & Tools',
    ...docsRoutes.map((r) => `- [${r.title}](${DKP_CANONICAL_ORIGIN}${r.path})`),
    ...toolsRoutes.map((r) => `- [${r.title}](${DKP_CANONICAL_ORIGIN}${r.path})`)
  ]

  if (mcpEnabled) {
    lines.push(
      '',
      '## MCP Server (Read-Only on Vault & Public Corpus)',
      `- Remote Endpoint: ${DKP_CANONICAL_ORIGIN}/api/mcp (POST JSON-RPC 2.0, requires \`Authorization: Bearer dkp_live_...\`)`,
      '- Supported Protocol Revisions: `2026-07-28` (`server/discover` + Streamable HTTP headers `MCP-Protocol-Version`, `Mcp-Method`, `Mcp-Name`) and legacy `2025-11-25` (`initialize` handshake)',
      '- Tools: `sentinel_scan_code` (SAST read-only; if `useAi=true`, sends up to 6,000 chars to OpenRouter), `sentinel_graphrag_audit` (read-only on public corpus `dkp_public`; writes execution telemetry to `dkp_graph_runs`)',
      '- Local stdio proxy: `npx -y -p @devkernelpulse/cli dkp-mcp` (requires `DKP_API_KEY`)'
    )
  }

  if (posts.length > 0) {
    lines.push('', '## Latest Blog Articles')
    for (const post of posts.slice(0, 12)) {
      lines.push(`- [${post.title}](${post.url})`)
    }
  }

  if (nodes.length > 0) {
    lines.push('', '## Community Nodes')
    for (const node of nodes.slice(0, 12)) {
      lines.push(`- [${node.title}](${node.url})`)
    }
  }

  lines.push(
    '',
    '## Citation Policy',
    '- Public content on `/blog/`, `/nodes/`, `/docs/`, and `/tools/` may be indexed and cited with attribution to DevKernelPulse (https://devkernelpulse.org).',
    '- Hashes belong to the Verifiable Hash-Chained Audit Ledger (SHA-256).'
  )

  return lines.join('\n')
})