// server/utils/dkpSeoEngine.ts
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'

export const DKP_CANONICAL_ORIGIN = 'https://devkernelpulse.org'

export interface DkpStaticRouteEntry {
  path: string
  changefreq: 'hourly' | 'daily' | 'weekly' | 'monthly'
  priority: string
  title: string
  category: 'core' | 'docs' | 'tools' | 'community' | 'legal'
}

export const DKP_STATIC_ROUTES: DkpStaticRouteEntry[] = [
  { path: '', changefreq: 'hourly', priority: '1.0', title: 'DevKernelPulse Home', category: 'core' },
  { path: '/feed', changefreq: 'hourly', priority: '0.9', title: 'DKP Live Tech Feed', category: 'community' },
  { path: '/blog', changefreq: 'daily', priority: '0.9', title: 'DKP Engineering Blog', category: 'core' },
  { path: '/nodes', changefreq: 'hourly', priority: '0.9', title: 'DKP Community Nodes & Forum', category: 'community' },
  { path: '/news', changefreq: 'hourly', priority: '0.9', title: 'Tech News & AI Signals', category: 'community' },
  { path: '/newest', changefreq: 'hourly', priority: '0.8', title: 'Latest Submissions', category: 'community' },
  { path: '/ask', changefreq: 'daily', priority: '0.8', title: 'Ask DKP Developers', category: 'community' },
  { path: '/show', changefreq: 'daily', priority: '0.8', title: 'Show DKP Projects', category: 'community' },
  { path: '/dkp_bounties', changefreq: 'daily', priority: '0.8', title: 'DKP Bounties & $PULSE', category: 'community' },
  { path: '/shop', changefreq: 'weekly', priority: '0.8', title: 'DKP Shop & API Pass', category: 'core' },
  { path: '/roadmap', changefreq: 'weekly', priority: '0.8', title: 'DKP Roadmap v2.8', category: 'core' },
  { path: '/features', changefreq: 'weekly', priority: '0.8', title: 'Platform Features', category: 'core' },
  { path: '/about', changefreq: 'monthly', priority: '0.7', title: 'About DevKernelPulse', category: 'core' },
  { path: '/guidelines', changefreq: 'monthly', priority: '0.6', title: 'Community Guidelines', category: 'community' },
  { path: '/status', changefreq: 'daily', priority: '0.6', title: 'System Status & Telemetry', category: 'core' },
  { path: '/contact', changefreq: 'monthly', priority: '0.6', title: 'Contact', category: 'core' },
  { path: '/docs', changefreq: 'weekly', priority: '0.9', title: 'Documentation Hub', category: 'docs' },
  { path: '/docs/api', changefreq: 'weekly', priority: '0.9', title: 'DKP API Reference', category: 'docs' },
  { path: '/docs/ecosystem', changefreq: 'weekly', priority: '0.9', title: 'DKP Ecosystem Architecture', category: 'docs' },
  { path: '/docs/sdk', changefreq: 'weekly', priority: '0.9', title: '@devkernelpulse/sdk Docs', category: 'docs' },
  { path: '/tools', changefreq: 'weekly', priority: '0.8', title: 'DKP Developer Tools Suite', category: 'tools' },
  { path: '/tools/terminal', changefreq: 'weekly', priority: '0.7', title: 'DKP Web Terminal', category: 'tools' },
  { path: '/tools/sentinel-graphrag', changefreq: 'weekly', priority: '0.9', title: 'Sentinel GraphRAG (PulseGraph Engine)', category: 'tools' },
  { path: '/tools/sentinel-scan', changefreq: 'weekly', priority: '0.8', title: 'Sentinel Scan (SAST + Scan Attestation)', category: 'tools' },
  { path: '/tools/nexus-api-explorer', changefreq: 'weekly', priority: '0.8', title: 'Nexus API Explorer', category: 'tools' },
  { path: '/tools/openui-studio', changefreq: 'weekly', priority: '0.8', title: 'OpenUI Studio AI', category: 'tools' },
  { path: '/tools/cli-toolkit', changefreq: 'weekly', priority: '0.7', title: 'DKP CLI Toolkit', category: 'tools' },
  { path: '/tools/proof-of-code', changefreq: 'weekly', priority: '0.8', title: 'Proof of Code Vault Verifier', category: 'tools' },
  { path: '/tools/ai-scanner', changefreq: 'weekly', priority: '0.7', title: 'AI Security Scanner', category: 'tools' },
  { path: '/tools/ai-repo-scanner', changefreq: 'weekly', priority: '0.7', title: 'AI Repo Scanner', category: 'tools' },
  { path: '/playground', changefreq: 'weekly', priority: '0.7', title: 'AI & OpenUI Playground', category: 'tools' },
  { path: '/legal/privacy', changefreq: 'monthly', priority: '0.4', title: 'Privacy Policy', category: 'legal' },
  { path: '/legal/terms', changefreq: 'monthly', priority: '0.4', title: 'Terms of Service', category: 'legal' },
  { path: '/legal/cookies', changefreq: 'monthly', priority: '0.4', title: 'Cookie Policy', category: 'legal' }
]

export interface DkpIndexableItem {
  kind: 'blog' | 'node' | 'thread' | 'story'
  url: string
  title: string
  description: string
  author: string
  category: string
  notarizationHash?: string
  updatedAt: string
}

export function escapeXml(unsafe: unknown): string {
  return String(unsafe ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

function toIsoDate(val: unknown): string {
  const d = val ? new Date(String(val)) : new Date()
  return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString()
}

export async function fetchIndexableDkpContent(): Promise<{
  posts: DkpIndexableItem[]
  nodes: DkpIndexableItem[]
  threads: DkpIndexableItem[]
  stories: DkpIndexableItem[]
}> {
  const result = {
    posts: [] as DkpIndexableItem[],
    nodes: [] as DkpIndexableItem[],
    threads: [] as DkpIndexableItem[],
    stories: [] as DkpIndexableItem[]
  }

  let db: any = null
  try {
    db = await getDb()
  } catch {
    db = null
  }
  if (!db) return result

  // 1. BLOG POSTS (76 record pubblicati)
  try {
    const rows = extractRows(
      await db.execute(sql`
        SELECT
          slug,
          title,
          COALESCE(NULLIF(TRIM(excerpt), ''), NULLIF(TRIM(subtitle), ''), LEFT(TRIM(content), 220), '') AS description,
          COALESCE(NULLIF(TRIM(stack), ''), 'Engineering') AS category,
          vault_hash,
          COALESCE(updated_at, created_at, NOW()) AS updated_at
        FROM blog_posts
        WHERE slug IS NOT NULL AND slug <> ''
          AND UPPER(COALESCE(status, 'PUBLISHED')) = 'PUBLISHED'
        ORDER BY COALESCE(updated_at, created_at) DESC
        LIMIT 1000;
      `)
    )

    result.posts = rows.map((r: any) => ({
      kind: 'blog' as const,
      url: `${DKP_CANONICAL_ORIGIN}/blog/${encodeURIComponent(String(r.slug).trim())}`,
      title: String(r.title || r.slug),
      description: String(r.description || `Approfondimento tecnico su ${r.title || r.slug} — DevKernelPulse`)
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 260),
      author: 'Alessandro De Paola',
      category: String(r.category || 'Engineering'),
      notarizationHash: r.vault_hash ? String(r.vault_hash) : undefined,
      updatedAt: toIsoDate(r.updated_at)
    }))
  } catch (err) {
    console.warn('[dkpSeoEngine] Errore blog_posts:', err)
  }

  // 2. NODI TEMATICI PUBBLICI (158 record)
  try {
    const rows = extractRows(
      await db.execute(sql`
        SELECT
          slug,
          name,
          COALESCE(NULLIF(TRIM(description), ''), '') AS description,
          COALESCE(NULLIF(TRIM(category), ''), 'DKP Talks') AS category,
          COALESCE(created_at, NOW()) AS updated_at
        FROM nodes
        WHERE slug IS NOT NULL AND slug <> ''
          AND COALESCE(is_private, false) = false
        ORDER BY id ASC
        LIMIT 500;
      `)
    )

    result.nodes = rows.map((r: any) => ({
      kind: 'node' as const,
      url: `${DKP_CANONICAL_ORIGIN}/nodes/n/${encodeURIComponent(String(r.slug).trim())}`,
      title: String(r.name || r.slug),
      description: String(r.description || `Nodo tematico ${r.name || r.slug} nella community DevKernelPulse.`)
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 240),
      author: 'DevKernelPulse Community',
      category: String(r.category || 'DKP Talks'),
      updatedAt: toIsoDate(r.updated_at)
    }))
  } catch (err) {
    console.warn('[dkpSeoEngine] Errore nodes:', err)
  }

  // 3. DISCUSSIONI FORUM (378 record su node_posts -> /nodes/thread/[id])
  try {
    const rows = extractRows(
      await db.execute(sql`
        SELECT
          np.id,
          np.title,
          LEFT(COALESCE(NULLIF(TRIM(np.content), ''), ''), 240) AS description,
          COALESCE(NULLIF(TRIM(n.name), ''), 'DKP Talks') AS node_name,
          np.vault_hash,
          COALESCE(np.updated_at, np.created_at, NOW()) AS updated_at
        FROM node_posts np
        LEFT JOIN nodes n ON n.id = np.node_id
        WHERE np.title IS NOT NULL AND np.title <> ''
          AND COALESCE(n.is_private, false) = false
        ORDER BY COALESCE(np.updated_at, np.created_at) DESC
        LIMIT 2000;
      `)
    )

    result.threads = rows.map((r: any) => ({
      kind: 'thread' as const,
      url: `${DKP_CANONICAL_ORIGIN}/nodes/thread/${encodeURIComponent(String(r.id))}`,
      title: String(r.title),
      description: String(r.description || `Discussione tecnica su ${r.title} nella community DevKernelPulse.`)
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 240),
      author: 'DKP Member',
      category: String(r.node_name || 'DKP Talks'),
      notarizationHash: r.vault_hash ? String(r.vault_hash) : undefined,
      updatedAt: toIsoDate(r.updated_at)
    }))
  } catch (err) {
    console.warn('[dkpSeoEngine] Errore node_posts:', err)
  }

  // 4. SEGNALI TECH & NEWS AI-CURATE (1.821 record su hn_stories -> /news/[slug])
  try {
    const rows = extractRows(
      await db.execute(sql`
        SELECT
          id,
          hn_id,
          slug,
          title,
          COALESCE(NULLIF(TRIM(summary_it), ''), '') AS description,
          COALESCE(NULLIF(TRIM(hn_by), ''), 'DKP Sentinel') AS author,
          COALESCE(NULLIF(TRIM(category), ''), 'Tech Intelligence') AS category,
          sentinel_hash,
          COALESCE(updated_at, created_at, NOW()) AS updated_at
        FROM hn_stories
        WHERE title IS NOT NULL AND title <> ''
        ORDER BY COALESCE(updated_at, created_at) DESC
        LIMIT 5000;
      `)
    )

    result.stories = rows.map((r: any) => {
      const cleanSlug = r.slug ? String(r.slug).trim() : `story-${r.hn_id || r.id}`
      return {
        kind: 'story' as const,
        url: `${DKP_CANONICAL_ORIGIN}/news/${encodeURIComponent(cleanSlug)}`,
        title: String(r.title),
        description: String(r.description || `Analisi tecnica e discussione community su ${r.title}.`)
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 240),
        author: String(r.author || 'DKP Sentinel'),
        category: String(r.category || 'Tech Intelligence'),
        notarizationHash: r.sentinel_hash ? String(r.sentinel_hash) : undefined,
        updatedAt: toIsoDate(r.updated_at)
      }
    })
  } catch (err) {
    console.warn('[dkpSeoEngine] Errore hn_stories:', err)
  }

  return result
}