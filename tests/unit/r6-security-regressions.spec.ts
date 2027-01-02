import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { sanitizeBlogHtml, safeVideoEmbedUrl } from '../../app/utils/sanitizeBlogHtml'

const readRepo = (rel: string) => fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8')

describe('R6 security & integrity regressions', () => {
  it('bounties index endpoint does not call .catch() on synchronous getDb()', () => {
    const src = readRepo('server/api/bounties/index.get.ts')
    expect(src).not.toMatch(/getDb\s*\(\s*\)\s*\.catch\s*\(/)
    expect(src).toContain('dkp_bounties')
    expect(src).toContain('dkp_bounty_claims')
    expect(src).toContain('private, no-store')
  })

  it('bounties claim endpoint exists, requires auth, ignores client rewardPulse, and guards URL', () => {
    const src = readRepo('server/api/bounties/claim.post.ts')
    expect(src).toContain('extractDkpUserFromEvent')
    expect(src).toContain('ON CONFLICT (bounty_id, user_id)')
    expect(src).toContain('github.com')
    expect(src).not.toMatch(/body\??\.rewardPulse/)
  })

  it('bounties page removes alexdpl bypass, fake catalog fallback, and swallowed claim errors', () => {
    const src = readRepo('app/pages/bounties/index.vue')
    expect(src).not.toContain("'alexdpl'")
    expect(src).not.toContain('expandedBountiesCatalog')
    expect(src).not.toMatch(/\/api\/bounties\/claim'[\s\S]{0,220}\.catch\(\(\)\s*=>\s*null\)/)
    expect(src).toContain('isGithubUrl(bounty.url)')
  })

  it('api-console removes hardcoded admin role, fake KPIs, and client role escalation', () => {
    const src = readRepo('app/pages/api-console.vue')
    expect(src).not.toContain("username: 'alexdpl'")
    expect(src).not.toContain("role: 'admin'")
    expect(src).not.toContain("user.role = 'admin'")
    expect(src).not.toContain("'28,490'")
    expect(src).not.toContain("'0.01%'")
    expect(src).not.toContain('realLatency.value = 14')
    expect(src).toContain('useAuthCore()')
  })

  it('sentinel-scan uses getTrustedClientIp, shared Postgres buckets, and canonical BlockchainService', () => {
    const src = readRepo('server/api/tools/sentinel-scan.post.ts')
    expect(src).toContain('getTrustedClientIp(event)')
    expect(src).not.toMatch(/getRequestHeader\(event,\s*'x-forwarded-for'\)[\s\S]{0,80}\.split\(','\)\[0\]/)
    expect(src).toContain('dkp_rate_limit_buckets')
    expect(src).toContain('BlockchainService.notarizeEntity')
    expect(src).not.toContain('ON CONFLICT (vault_hash) DO NOTHING')
    expect(src).not.toMatch(/VALUES\s*\(\s*1,\s*'sentinel-scan'/)
    expect(src).not.toMatch(/VALUES\s*\(\s*\$\{nodeId\},\s*1,/)

    const rl = readRepo('server/middleware/rateLimit.ts')
    expect(rl).toContain("INTERVAL '2 hours'")

    const bc = readRepo('server/utils/blockchainService.ts')
    expect(bc).toContain("'sentinel_scan'")
    expect(bc).toContain('contentHashOverride')
  })

  it('ArchGuard DOM-XSS rule evaluates line-by-line instead of whitelisting whole blocks', () => {
    const src = readRepo('server/utils/knowledgeDependabot.ts')
    expect(src).toContain('isSafeDomXssLine')
    expect(src).toMatch(/split\(\/\\r\?\\n\/\)\.some/)
  })

  it('blog slug sanitizes rendered HTML via sanitizeBlogHtml before v-html', () => {
    const src = readRepo('app/pages/blog/[slug].vue')
    expect(src).toContain('sanitizeBlogHtml')
    expect(src).toContain('v-html="sanitizedContent"')

    const dirty = '<p>Ciao</p><script>alert(1)</script><img src="x" onerror="alert(2)"><a href="javascript:alert(3)">bad</a><a href="https://devkernelpulse.org">ok</a><iframe src="https://evil.example/embed"></iframe><iframe src="https://www.youtube.com/embed/dQw4w9WgXcQ"></iframe><button type="button" class="dkp-copy-btn" data-code-id="code-block-0">Copia</button>'
    const clean = sanitizeBlogHtml(dirty)
    expect(clean).toContain('<p>Ciao</p>')
    expect(clean).not.toContain('<script')
    expect(clean).not.toContain('onerror')
    expect(clean).not.toContain('javascript:')
    expect(clean).toContain('rel="noopener noreferrer"')
    expect(clean).not.toContain('evil.example')
    expect(clean).toContain('https://www.youtube.com/embed/dQw4w9WgXcQ')
    expect(clean).toContain('data-code-id="code-block-0"')
    expect(safeVideoEmbedUrl('https://evil.example/x')).toBeNull()
  })

  it('aligns confirmed SDK version references to 2.8.2', () => {
    const targets = [
      'app/components/Navbar.vue',
      'app/data/roadmap.ts',
      'app/pages/about.vue',
      'app/pages/docs/ecosystem.vue',
      'app/pages/docs/sdk.vue',
      'app/pages/features.vue',
      'app/pages/roadmap.vue',
      'app/pages/settings.vue',
      'docs/API-SPEC.md',
      'README.md'
    ]
    for (const rel of targets) {
      const src = readRepo(rel)
      expect(src, rel).not.toMatch(/@devkernelpulse\/sdk[\s@]+v?2\.8\.[01]\b/)
      expect(src, rel).not.toMatch(/\bSDK v2\.8\.[01]\b/)
    }
    const apiSpec = readRepo('docs/API-SPEC.md')
    expect(apiSpec).toContain('2.8.2')
    expect(apiSpec).not.toContain('2.8.1')
  })
})
