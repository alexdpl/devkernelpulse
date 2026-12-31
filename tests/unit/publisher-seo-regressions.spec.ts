import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { sanitizeBlogHtml } from '../../app/utils/sanitizeBlogHtml'

const readRepo = (rel: string) => fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8')

describe('Publisher atomic quota regressions', () => {
  const routes = [
    'server/api/publisher/nodes/comments.post.ts',
    'server/api/publisher/blog/comments.post.ts',
    'server/api/publisher/blog/posts.post.ts',
    'server/api/publisher/blog/posts/[slug].put.ts',
    'server/api/publisher/nodes/threads.post.ts'
  ]

  for (const rel of routes) {
    it(`${rel} consumes quota atomically with refund on failure`, () => {
      const src = readRepo(rel)
      expect(src).toContain('consumePublisherQuotaAtomic(db, ctx)')
      expect(src).toContain('refundPublisherQuota(db, ctx)')
      expect(src).not.toContain('assertPublisherQuota')
    })
  }

  it('nodes/threads.post.ts emits canonical /nodes/n/ URLs', () => {
    const src = readRepo('server/api/publisher/nodes/threads.post.ts')
    expect(src).not.toContain('https://devkernelpulse.org/nodes/${encodeURIComponent')
    expect(src).toContain('/nodes/n/${encodeURIComponent')
  })
})

describe('SEO, sitemap, and duplicate H1 regressions', () => {
  it('sitemap.xml.ts filters private nodes in SQL and reuses DKP_STATIC_ROUTES', () => {
    const sitemap = readRepo('server/routes/sitemap.xml.ts')
    expect(sitemap).toContain('DKP_STATIC_ROUTES')
    expect(sitemap).toMatch(/FROM nodes[\s\S]{0,160}COALESCE\(is_private,\s*false\)\s*=\s*false/)
    expect(sitemap).not.toContain('SELECT * FROM nodes')
    expect(sitemap).not.toContain('{ loc: `${baseUrl}/docs/faq`')
  })

  it('dkpSeoEngine.ts includes previously drifting docs routes and drops missing /playground', () => {
    const seo = readRepo('server/utils/dkpSeoEngine.ts')
    for (const p of ['/docs/faq', '/docs/cli-automation', '/docs/gamification', '/docs/BEMYAGENT.md', '/jobs', '/quests', '/vault', '/legal']) {
      expect(seo).toContain(`path: '${p}'`)
    }
    expect(seo).not.toContain("path: '/playground'")
  })

  it('llms.txt.ts, llms-full.txt.ts, and ai-knowledge.json.ts consume DKP_STATIC_ROUTES cleanly', () => {
    const llms = readRepo('server/routes/llms.txt.ts')
    expect(llms).toContain('DKP_STATIC_ROUTES')
    expect(llms).toContain('dkp_graph_runs')
    expect(llms).toContain('OpenRouter')

    const llmsFull = readRepo('server/routes/llms-full.txt.ts')
    expect(llmsFull).toContain('DKP_STATIC_ROUTES')
    expect(llmsFull).toContain('Scope note')

    const aiJson = readRepo('server/routes/ai-knowledge.json.ts')
    expect(aiJson).toContain('DKP_STATIC_ROUTES')
    expect(aiJson).toContain('hasPart:')
  })

  it('prevents duplicate H1 on ecosystem, features, and cli-automation pages', () => {
    for (const rel of [
      'app/pages/docs/ecosystem.vue',
      'app/pages/features.vue',
      'app/pages/docs/cli-automation.vue'
    ]) {
      const src = readRepo(rel)
      expect(src, rel).toContain(':hide-section-header="true"')
    }
  })

  it('downgrades body <h1> tags (including after cover markup) to <h2> when downgradeH1ToH2 is enabled', () => {
    const html = '<div class="cover"><img src="https://devkernelpulse.org/cover.png" alt="cover"></div><h1>Open Mercato</h1><p>Body</p>'
    const downgraded = sanitizeBlogHtml(html, { downgradeH1ToH2: true })
    expect(downgraded).not.toContain('<h1')
    expect(downgraded).toContain('<h2>Open Mercato</h2>')

    const defaultMode = sanitizeBlogHtml(html)
    expect(defaultMode).toContain('<h1>Open Mercato</h1>')

    expect(readRepo('app/pages/blog/[slug].vue')).toContain('downgradeH1ToH2: true')
    expect(readRepo('app/pages/[lang]/blog/[slug].vue')).toContain('downgradeH1ToH2: true')
  })
})
