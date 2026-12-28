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
      '## MCP Server (Read-Only)',
      `- Remote Endpoint: ${DKP_CANONICAL_ORIGIN}/api/mcp (POST JSON-RPC 2.0, requires \`Authorization: Bearer dkp_live_...\`)`,
      '- Tools: `sentinel_scan_code` (SAST read-only, no Vault writes), `sentinel_graphrag_audit` (public corpus `dkp_public`)'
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