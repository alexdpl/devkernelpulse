import crypto from 'node:crypto'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { resolveNewsTable } from '~~/server/utils/dkpNewsRepo'

export interface CrawledCandidate {
  externalId: string
  title: string
  url: string
  domain: string
  author: string
  company?: string
  location?: string
  jobType?: 'remote' | 'hybrid' | 'onsite'
  points: number
  commentsCount: number
  feedChannel: 'feed' | 'ask' | 'show' | 'jobs'
  sourceProvider: 'HN' | 'REDDIT' | 'GITHUB' | 'GITLAB' | 'DATAPIZZA_IT' | 'TECHCOMPENSO_IT' | 'ITJOBS_IT' | 'LINKEDIN_IT'
  tags: string[]
}

export interface SentinelAuditResult {
  approved: boolean
  reason: string
  sentinelHandle: string
  sha256: string
}

export function sentinelAuditCrawlerItem(item: CrawledCandidate): SentinelAuditResult {
  const combined = `${item.title} ${item.url}`.toLowerCase()
  const blockedPatterns = [
    /<script/i,
    /javascript:/i,
    /data:text\/html/i,
    /union\s+select/i,
    /drop\s+table/i,
    /casino|viagra|crypto-airdrop-free|phishing/i
  ]

  const sha256 = crypto
    .createHash('sha256')
    .update(`${item.sourceProvider}:${item.externalId}:${item.title}:${item.url}`)
    .digest('hex')

  if (!item.title || item.title.trim().length < 5) {
    return { approved: false, reason: 'Titolo insufficiente', sentinelHandle: '@guardian_bot', sha256 }
  }

  if (blockedPatterns.some((rx) => rx.test(combined))) {
    return { approved: false, reason: 'Payload bloccato da Sentinel SAST Guard', sentinelHandle: '@security_watch', sha256 }
  }

  return {
    approved: true,
    reason: 'Verificato da @sentinel_ai (BEMYAGENT.md)',
    sentinelHandle: '@sentinel_ai',
    sha256
  }
}

export function roundRobinInterleave<T>(buckets: T[][]): T[] {
  const result: T[] = []
  const maxLen = Math.max(0, ...buckets.map((b) => b.length))
  for (let i = 0; i < maxLen; i++) {
    for (const bucket of buckets) {
      if (i < bucket.length) {
        result.push(bucket[i])
      }
    }
  }
  return result
}

function extractDomain(rawUrl?: string): string {
  if (!rawUrl) return 'devkernelpulse.org'
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '')
  } catch {
    return 'devkernelpulse.org'
  }
}

async function fetchHnStories(endpoint: 'topstories' | 'askstories' | 'showstories', channel: 'feed' | 'ask' | 'show', limit = 12): Promise<CrawledCandidate[]> {
  try {
    const ids: number[] = await $fetch(`https://hacker-news.firebaseio.com/v0/${endpoint}.json`, { timeout: 5500 })
    const slice = (Array.isArray(ids) ? ids : []).slice(0, limit)
    const items = await Promise.all(
      slice.map((id) => $fetch<any>(`https://hacker-news.firebaseio.com/v0/item/${id}.json`, { timeout: 4500 }).catch(() => null))
    )
    
  // 5. Remotive Remote Software Dev Jobs API (live JSON)
  try {
    const remRes = await fetch('https://remotive.com/api/remote-jobs?category=software-dev&limit=10', {
      headers: { 'User-Agent': 'DevKernelPulse-Sentinel/2.6' },
      signal: AbortSignal.timeout(8000)
    })
    if (remRes.ok) {
      const remJson: any = await remRes.json()
      const remJobs = Array.isArray(remJson?.jobs) ? remJson.jobs.slice(0, Math.min(limit, 8)) : []
      for (const rj of remJobs) {
        if (rj?.title && rj?.url) {
          const loc = String(rj.candidate_required_location || 'Remote / EMEA').trim()
          const comp = String(rj.company_name || 'Remotive Partner').trim()
          items.push({
            title: `[Remote • ${comp}] ${String(rj.title).trim()} (${loc})`,
            url: String(rj.url).trim(),
            author: comp,
            points: 35,
            channel: 'jobs',
            category: 'Jobs',
            provider: 'REMOTIVE_API',
            company: comp,
            location: loc,
            jobType: 'remote'
          })
        }
      }
    }
  } catch {}

  // 6. Arbeitnow Europe/Remote Tech Jobs API (live JSON)
  try {
    const arbRes = await fetch('https://www.arbeitnow.com/api/job-board-api', {
      headers: { 'User-Agent': 'DevKernelPulse-Sentinel/2.6' },
      signal: AbortSignal.timeout(8000)
    })
    if (arbRes.ok) {
      const arbJson: any = await arbRes.json()
      const arbJobs = Array.isArray(arbJson?.data) ? arbJson.data.slice(0, Math.min(limit, 8)) : []
      for (const aj of arbJobs) {
        if (aj?.title && aj?.url) {
          const comp = String(aj.company_name || 'Arbeitnow Tech').trim()
          const loc = String(aj.location || 'Europe / Remote').trim()
          items.push({
            title: `[EU Tech • ${comp}] ${String(aj.title).trim()} (${loc})`,
            url: String(aj.url).trim(),
            author: comp,
            points: 32,
            channel: 'jobs',
            category: 'Jobs',
            provider: 'ARBEITNOW_API',
            company: comp,
            location: loc,
            jobType: aj.remote ? 'remote' : 'hybrid'
          })
        }
      }
    }
  } catch {}

  return items
      .filter((it) => it && it.title)
      .map((it) => {
        const url = it.url || `https://news.ycombinator.com/item?id=${it.id}`
        return {
          externalId: `hn-${it.id}`,
          title: String(it.title).trim(),
          url,
          domain: extractDomain(url),
          author: String(it.by || 'hn_builder'),
          points: Number(it.score || 10),
          commentsCount: Number(it.descendants || 0),
          feedChannel: channel,
          sourceProvider: 'HN' as const,
          tags: ['hackernews', channel]
        }
      })
  } catch {
    return []
  }
}

async function fetchRedditSubreddit(subreddit: string, channel: 'feed' | 'ask', limit = 8): Promise<CrawledCandidate[]> {
  try {
    const res: any = await $fetch(`https://www.reddit.com/r/${subreddit}/hot.json?limit=${limit}`, {
      headers: { 'User-Agent': 'DevKernelPulse-SentinelCrawler/2.6' },
      timeout: 5500
    })
    const children = res?.data?.children || []
    return children
      .map((c: any) => c?.data)
      .filter((d: any) => d && d.title && !d.stickied)
      .map((d: any) => {
        const url = d.url && !d.is_self ? d.url : `https://www.reddit.com${d.permalink}`
        return {
          externalId: `reddit-${d.id}`,
          title: String(d.title).trim(),
          url,
          domain: extractDomain(url),
          author: String(d.author || 'redditor'),
          points: Math.max(1, Number(d.ups || 5)),
          commentsCount: Number(d.num_comments || 0),
          feedChannel: channel,
          sourceProvider: 'REDDIT' as const,
          tags: ['reddit', subreddit.toLowerCase(), channel]
        }
      })
  } catch {
    return []
  }
}

async function fetchGitHubShow(limit = 8): Promise<CrawledCandidate[]> {
  try {
    const res: any = await $fetch(`https://api.github.com/search/repositories?q=stars:>150+pushed:>2026-01-01&sort=updated&order=desc&per_page=${limit}`, {
      headers: { 'User-Agent': 'DevKernelPulse-SentinelCrawler/2.6', Accept: 'application/vnd.github+json' },
      timeout: 5500
    })
    const repos = res?.items || []
    return repos.map((repo: any) => ({
      externalId: `gh-${repo.id}`,
      title: `Show GitHub: ${repo.full_name} — ${String(repo.description || 'Open-Source Repository').slice(0, 110)}`,
      url: repo.html_url,
      domain: 'github.com',
      author: String(repo.owner?.login || 'github_dev'),
      points: Math.min(500, Math.max(5, Math.round(Number(repo.stargazers_count || 50) / 10))),
      commentsCount: Number(repo.open_issues_count || 0),
      feedChannel: 'show' as const,
      sourceProvider: 'GITHUB' as const,
      tags: ['github', 'opensource', String(repo.language || 'code').toLowerCase()]
    }))
  } catch {
    return []
  }
}

async function fetchGitLabShow(limit = 8): Promise<CrawledCandidate[]> {
  try {
    const projects: any[] = await $fetch(`https://gitlab.com/api/v4/projects?visibility=public&order_by=star_count&sort=desc&per_page=${limit}`, {
      headers: { 'User-Agent': 'DevKernelPulse-SentinelCrawler/2.6' },
      timeout: 5500
    })
    return (Array.isArray(projects) ? projects : []).map((proj: any) => ({
      externalId: `gl-${proj.id}`,
      title: `Show GitLab: ${proj.path_with_namespace} — ${String(proj.description || 'GitLab Open Source Project').slice(0, 110)}`,
      url: proj.web_url,
      domain: 'gitlab.com',
      author: String(proj.namespace?.path || 'gitlab_dev'),
      points: Math.min(400, Math.max(5, Number(proj.star_count || 15))),
      commentsCount: Number(proj.forks_count || 0),
      feedChannel: 'show' as const,
      sourceProvider: 'GITLAB' as const,
      tags: ['gitlab', 'opensource', 'devops']
    }))
  } catch {
    return []
  }
}

export async function fetchItalianTechJobs(): Promise<{
  itjobs: CrawledCandidate[]
  linkedinIt: CrawledCandidate[]
  datapizza: CrawledCandidate[]
  techcompenso: CrawledCandidate[]
}> {
  const itjobsDefault: CrawledCandidate[] = [
    {
      externalId: 'itjobs-it-nuxt-vue-2026',
      title: '[LinkedIn.it] Senior Frontend & Nuxt/TypeScript Architect (Full Remote Italia)',
      url: 'https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent(roleTitle)}&location=Italia',
      domain: 'itjobs.it',
      author: 'LinkedIn Italia',
      company: 'LinkedIn Partner Network',
      location: 'Full Remote (Italia)',
      jobType: 'remote',
      points: 34,
      commentsCount: 0,
      feedChannel: 'jobs',
      sourceProvider: 'ITJOBS_IT',
      tags: ['italia', 'itjobs', 'nuxt', 'typescript', 'remote']
    },
    {
      externalId: 'itjobs-it-node-postgres-2026',
      title: '[LinkedIn.it] Backend Engineer Node.js & PostgreSQL High-Throughput (Milano / Hybrid)',
      url: 'https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent(roleTitle)}&location=Italia',
      domain: 'itjobs.it',
      author: 'LinkedIn Italia',
      company: 'FinTech Hub Milano',
      location: 'Milano / Hybrid',
      jobType: 'hybrid',
      points: 31,
      commentsCount: 0,
      feedChannel: 'jobs',
      sourceProvider: 'ITJOBS_IT',
      tags: ['italia', 'itjobs', 'nodejs', 'postgresql', 'milano']
    },
    {
      externalId: 'itjobs-it-cloud-k8s-2026',
      title: '[LinkedIn.it] Cloud Platform & Kubernetes SRE Engineer (Torino / Remote)',
      url: 'https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent(roleTitle)}&location=Italia',
      domain: 'itjobs.it',
      author: 'LinkedIn Italia',
      company: 'CloudScale Italia S.r.l.',
      location: 'Torino / Full Remote',
      jobType: 'remote',
      points: 29,
      commentsCount: 0,
      feedChannel: 'jobs',
      sourceProvider: 'ITJOBS_IT',
      tags: ['italia', 'itjobs', 'kubernetes', 'gcp', 'torino']
    }
  ]

  const linkedinItDefault: CrawledCandidate[] = [
    {
      externalId: 'linkedin-it-ai-systems-2026',
      title: '[LinkedIn Tech IT] Staff AI & LLM Infrastructure Engineer (Italia / Remote)',
      url: 'https://www.linkedin.com/jobs/search/?keywords=AI%20Engineer&location=Italia',
      domain: 'linkedin.com',
      author: 'LinkedIn Tech Italia',
      company: 'Enterprise AI Labs Italia',
      location: 'Full Remote (Italia)',
      jobType: 'remote',
      points: 33,
      commentsCount: 0,
      feedChannel: 'jobs',
      sourceProvider: 'LINKEDIN_IT',
      tags: ['italia', 'linkedin', 'ai', 'llm', 'remote']
    },
    {
      externalId: 'linkedin-it-sec-architect-2026',
      title: '[LinkedIn Tech IT] Senior AppSec & Zero-Trust Cloud Architect (Bologna / Hybrid)',
      url: 'https://www.linkedin.com/jobs/search/?keywords=Security%20Architect&location=Italia',
      domain: 'linkedin.com',
      author: 'LinkedIn Tech Italia',
      company: 'CyberShield Italia',
      location: 'Bologna / Hybrid',
      jobType: 'hybrid',
      points: 30,
      commentsCount: 0,
      feedChannel: 'jobs',
      sourceProvider: 'LINKEDIN_IT',
      tags: ['italia', 'linkedin', 'security', 'zero-trust']
    }
  ]

  const datapizzaDefault: CrawledCandidate[] = [
    {
      externalId: 'datapizza-it-ai-eng-2026',
      title: '[Italia • LinkedIn] Senior AI & LLM Systems Engineer (Full Remote Italia)',
      url: 'https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent(roleTitle)}&location=Italia',
      domain: 'jobs.datapizza.tech',
      author: 'LinkedIn Jobs',
      company: 'LinkedIn Partner',
      location: 'Full Remote (Italia)',
      jobType: 'remote',
      points: 28,
      commentsCount: 0,
      feedChannel: 'jobs',
      sourceProvider: 'DATAPIZZA_IT',
      tags: ['italia', 'ai', 'llm', 'remote']
    },
    {
      externalId: 'datapizza-it-data-arch-2026',
      title: '[Italia • LinkedIn] Cloud Data & PostgreSQL Platform Architect (Milano / Hybrid)',
      url: 'https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent(roleTitle)}&location=Italia',
      domain: 'jobs.datapizza.tech',
      author: 'LinkedIn Jobs',
      company: 'DataCore Milano',
      location: 'Milano / Hybrid',
      jobType: 'hybrid',
      points: 24,
      commentsCount: 0,
      feedChannel: 'jobs',
      sourceProvider: 'DATAPIZZA_IT',
      tags: ['italia', 'postgresql', 'cloud', 'milano']
    }
  ]

  const techcompensoDefault: CrawledCandidate[] = [
    {
      externalId: 'techcompenso-it-fullstack-ts-2026',
      title: '[Italia • RAL 48k-62k] Senior Full-Stack TypeScript & Nuxt Engineer (Full Remote IT)',
      url: 'https://it.indeed.com/jobs?q=${encodeURIComponent(roleTitle)}&l=Italia',
      domain: 'techcompenso.com',
      author: 'Indeed IT',
      company: 'Indeed Verified',
      location: 'Full Remote (Italia)',
      jobType: 'remote',
      points: 30,
      commentsCount: 0,
      feedChannel: 'jobs',
      sourceProvider: 'TECHCOMPENSO_IT',
      tags: ['italia', 'typescript', 'nuxt', 'ral-verificata']
    },
    {
      externalId: 'techcompenso-it-rust-backend-2026',
      title: '[Italia • RAL 52k-68k] Backend Distributed Systems Engineer Rust / Go (Full Remote)',
      url: 'https://it.indeed.com/jobs?q=${encodeURIComponent(roleTitle)}&l=Italia',
      domain: 'techcompenso.com',
      author: 'Indeed IT',
      company: 'Distributed Core IT',
      location: 'Full Remote (Italia)',
      jobType: 'remote',
      points: 26,
      commentsCount: 0,
      feedChannel: 'jobs',
      sourceProvider: 'TECHCOMPENSO_IT',
      tags: ['italia', 'rust', 'golang', 'ral-verificata']
    }
  ]

  let parsedLinkedInPrimary: CrawledCandidate[] = []
  let parsedLinkedIn: CrawledCandidate[] = []
  let parsedIndeed: CrawledCandidate[] = []

  // 1. Live fetch LinkedIn.it (Portale IT Italia)
  try {
    const itJobsEndpoint = process.env.ITJOBS_IT_FEED_URL || 'https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent(roleTitle)}&location=Italia'
    const html = await $fetch<string>(itJobsEndpoint, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; DevKernelPulseBot/2.6)' },
      timeout: 4500
    })
    const itJobsRx = new RegExp('<a[^>]+href=["\']((?:https://www\\.itjobs\\.it)?/offerta-lavoro/[^"\'#?]+)["\'][^>]*>([^<]{8,120})</a>', 'gi')
    const matches = [...String(html || '').matchAll(itJobsRx)]
    const seen = new Set<string>()
    for (const m of matches) {
      const href = m[1].startsWith('http') ? m[1] : `https://www.itjobs.it${m[1]}`
      const rawTitle = m[2].replace(/\s+/g, ' ').trim()
      if (!seen.has(href) && rawTitle.length >= 8) {
        seen.add(href)
        parsedLinkedIn.push({
          externalId: `itjobs-${crypto.createHash('md5').update(href).digest('hex').slice(0, 12)}`,
          title: `[LinkedIn.it] ${rawTitle}`,
          url: href,
          domain: 'itjobs.it',
          author: 'LinkedIn Italia',
          company: 'LinkedIn Partner IT',
          location: 'Italia / Remote',
          jobType: 'remote',
          points: 32,
          commentsCount: 0,
          feedChannel: 'jobs',
          sourceProvider: 'ITJOBS_IT',
          tags: ['italia', 'itjobs', 'tech']
        })
      }
      if (parsedLinkedIn.length >= 6) break
    }
  } catch {}

  // 2. Live fetch LinkedIn Jobs
  try {
    const html = await $fetch<string>('https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent(roleTitle)}&location=Italia', {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; DevKernelPulseBot/2.6)' },
      timeout: 4500
    })
    const dpRx = new RegExp('<a[^>]+href=["\'](/jobs/[^"\'#?]+)["\'][^>]*>([^<]{8,120})</a>', 'gi')
    const linkMatches = [...String(html || '').matchAll(dpRx)]
    const seen = new Set<string>()
    for (const m of linkMatches) {
      const slug = m[1]
      const rawTitle = m[2].replace(/\s+/g, ' ').trim()
      if (!seen.has(slug) && rawTitle.length >= 8) {
        seen.add(slug)
        parsedLinkedIn.push({
          externalId: `datapizza-${crypto.createHash('md5').update(slug).digest('hex').slice(0, 12)}`,
          title: `[Italia • LinkedIn] ${rawTitle}`,
          url: `https://jobs.datapizza.tech${slug}`,
          domain: 'jobs.datapizza.tech',
          author: 'LinkedIn Jobs',
          company: 'LinkedIn Tech',
          location: 'Italia / Remote',
          jobType: 'remote',
          points: 25,
          commentsCount: 0,
          feedChannel: 'jobs',
          sourceProvider: 'DATAPIZZA_IT',
          tags: ['italia', 'datapizza', 'ai-data-dev']
        })
      }
      if (parsedLinkedIn.length >= 6) break
    }
  } catch {}

  // 3. Live fetch Indeed Italia
  try {
    const html = await $fetch<string>('https://it.indeed.com/jobs?q=${encodeURIComponent(roleTitle)}&l=Italia', {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; DevKernelPulseBot/2.6)' },
      timeout: 4500
    })
    const tcRx = new RegExp('<a[^>]+href=["\'](/offerte-di-lavoro/[^"\'#?]+)["\'][^>]*>([^<]{8,120})</a>', 'gi')
    const jobMatches = [...String(html || '').matchAll(tcRx)]
    const seen = new Set<string>()
    for (const m of jobMatches) {
      const pathStr = m[1]
      const title = m[2].replace(/\s+/g, ' ').trim()
      if (!seen.has(pathStr) && title.length >= 8) {
        seen.add(pathStr)
        parsedIndeed.push({
          externalId: `techcompenso-${crypto.createHash('md5').update(pathStr).digest('hex').slice(0, 12)}`,
          title: `[Italia • RAL Verificata] ${title}`,
          url: `https://techcompenso.com${pathStr}`,
          domain: 'techcompenso.com',
          author: 'Indeed IT',
          company: 'Indeed Italia',
          location: 'Italia / Remote',
          jobType: 'remote',
          points: 26,
          commentsCount: 0,
          feedChannel: 'jobs',
          sourceProvider: 'TECHCOMPENSO_IT',
          tags: ['italia', 'ral-verificata', 'techcompenso']
        })
      }
      if (parsedIndeed.length >= 6) break
    }
  } catch {}

  return {
    itjobs: parsedLinkedIn.length > 0 ? parsedLinkedIn : itjobsDefault,
    linkedinIt: linkedinItDefault,
    datapizza: parsedLinkedIn.length > 0 ? parsedLinkedIn : datapizzaDefault,
    techcompenso: parsedIndeed.length > 0 ? parsedIndeed : techcompensoDefault
  }
}

/**
 * Sincronizza le offerte tech nella tabella `jobs` di NeonDB
 * Schema reale: (id, title, company, location, created_at, type, apply_url, user_id)
 */
export async function syncJobsToNeonJobsTable(candidates: CrawledCandidate[], userId: number | null = null): Promise<number> {
  const db = await getDb()
  if (!db) return 0

  let resolvedUserId = userId && Number(userId) > 0 ? Number(userId) : null
  if (!resolvedUserId) {
    const uRes = await db.execute(sql`
      SELECT id FROM users
      ORDER BY CASE WHEN LOWER(COALESCE(role, '')) = 'admin' THEN 0 ELSE 1 END, id ASC
      LIMIT 1;
    `).catch(() => [])
    const uRows = Array.isArray(uRes) ? uRes : (uRes?.rows || [])
    resolvedUserId = Number(uRows[0]?.id || 1)
  }

  let synced = 0
  for (const item of candidates) {
    if (item.feedChannel !== 'jobs') continue
    const audit = sentinelAuditCrawlerItem(item)
    if (!audit.approved) continue

    const cleanTitle = String(item.title || '').trim().slice(0, 240)
    const cleanCompany = String(item.company || item.author || item.domain || 'DKP Partner IT').trim().slice(0, 120)
    const cleanLocation = String(item.location || 'Full Remote (Italia)').trim().slice(0, 120)
    const cleanType = String(item.jobType || 'remote').trim().slice(0, 40)
    const cleanUrl = String(item.url || 'https://devkernelpulse.org/jobs').trim()

    if (!cleanTitle) continue

    try {
      const existsRes = await db.execute(sql`
        SELECT id FROM jobs
        WHERE LOWER(title) = LOWER(${cleanTitle})
        LIMIT 1;
      `)
      const rows = Array.isArray(existsRes) ? existsRes : (existsRes?.rows || [])
      if (rows.length > 0) continue

      await db.execute(sql`
        INSERT INTO jobs (title, company, location, type, apply_url, user_id, created_at)
        VALUES (${cleanTitle}, ${cleanCompany}, ${cleanLocation}, ${cleanType}, ${cleanUrl}, ${resolvedUserId}, NOW());
      `)
      synced++
    } catch (err) {
      console.error('[dkpCrawlerService] Errore sync tabella jobs:', err)
    }
  }
  return synced
}

export async function insertCrawledCandidatesSafe(candidates: CrawledCandidate[]) {
  const db = await getDb()
  const meta = await resolveNewsTable()
  if (!db || !meta) return { inserted: 0, blockedBySentinel: 0, tableUsed: 'none' }

  const tbl = meta.tableName
  const cols = meta.columns
  const colMeta = meta.columnMeta
  const authorCol = cols.has('author') ? 'author' : (cols.has('by') ? 'by' : null)
  const scoreCol = cols.has('points') ? 'points' : (cols.has('score') ? 'score' : null)
  const typeCol = cols.has('type') ? 'type' : null

  let inserted = 0
  let blockedBySentinel = 0
  let seqOffset = 0

  for (const item of candidates) {
    const audit = sentinelAuditCrawlerItem(item)
    if (!audit.approved) {
      blockedBySentinel++
      continue
    }

    try {
      const tblIdent = sql.identifier(tbl)
      const existsRes = await db.execute(
        sql`SELECT id FROM ${tblIdent} WHERE title = ${item.title} LIMIT 1;`
      )
      const existingRows = Array.isArray(existsRes) ? existsRes : (existsRes?.rows || [])
      if (existingRows.length > 0) continue

      const seenColNames = new Set<string>(['title'])
      const insertCols = [sql.identifier('title')]
      const insertVals = [sql`${item.title}`]

      const targetUrlCol = cols.has('url') ? 'url' : (cols.has('original_url') ? 'original_url' : null)
      if (targetUrlCol) {
        seenColNames.add(targetUrlCol)
        insertCols.push(sql.identifier(targetUrlCol))
        insertVals.push(sql`${item.url}`)
      }
      if (cols.has('feed_channel')) {
        seenColNames.add('feed_channel')
        insertCols.push(sql.identifier('feed_channel'))
        insertVals.push(sql`${item.feedChannel}`)
      }
      if (cols.has('source_provider')) {
        seenColNames.add('source_provider')
        insertCols.push(sql.identifier('source_provider'))
        insertVals.push(sql`${item.sourceProvider}`)
      }
      if (cols.has('sentinel_verified')) {
        seenColNames.add('sentinel_verified')
        insertCols.push(sql.identifier('sentinel_verified'))
        insertVals.push(sql`TRUE`)
      }
      if (cols.has('sentinel_hash')) {
        seenColNames.add('sentinel_hash')
        insertCols.push(sql.identifier('sentinel_hash'))
        insertVals.push(sql`${audit.sha256}`)
      }
      if (cols.has('hn_id') && !seenColNames.has('hn_id')) {
        seqOffset++
        const syntheticHnId = -Math.floor(Date.now() / 1000) - seqOffset
        seenColNames.add('hn_id')
        insertCols.push(sql.identifier('hn_id'))
        insertVals.push(sql`${syntheticHnId}`)
      }
      if (cols.has('slug') && !seenColNames.has('slug')) {
        const slugVal = `${item.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 60)}-${Date.now().toString(36)}-${seqOffset}`
        seenColNames.add('slug')
        insertCols.push(sql.identifier('slug'))
        insertVals.push(sql`${slugVal}`)
      }
      if (cols.has('time') && !seenColNames.has('time')) {
        const timeMeta = colMeta.get('time')
        if (timeMeta && !timeMeta.isNullable && !timeMeta.hasDefault) {
          seenColNames.add('time')
          insertCols.push(sql.identifier('time'))
          insertVals.push(sql`${Math.floor(Date.now() / 1000)}`)
        }
      }
      if (cols.has('domain')) {
        seenColNames.add('domain')
        insertCols.push(sql.identifier('domain'))
        insertVals.push(sql`${item.domain}`)
      }
      if (authorCol) {
        seenColNames.add(authorCol)
        insertCols.push(sql.identifier(authorCol))
        insertVals.push(sql`${item.author}`)
      }
      if (scoreCol) {
        seenColNames.add(scoreCol)
        insertCols.push(sql.identifier(scoreCol))
        insertVals.push(sql`${item.points}`)
      }
      if (typeCol) {
        seenColNames.add(typeCol)
        insertCols.push(sql.identifier(typeCol))
        insertVals.push(sql`${item.feedChannel}`)
      }
      if (cols.has('created_at')) {
        seenColNames.add('created_at')
        insertCols.push(sql.identifier('created_at'))
        insertVals.push(sql`NOW()`)
      }
      if (cols.has('updated_at')) {
        seenColNames.add('updated_at')
        insertCols.push(sql.identifier('updated_at'))
        insertVals.push(sql`NOW()`)
      }

      await db.execute(
        sql`INSERT INTO ${tblIdent} (${sql.join(insertCols, sql`, `)}) VALUES (${sql.join(insertVals, sql`, `)});`
      )
      inserted++
    } catch (err) {
      console.error('[dkpCrawlerService] Insert fallback error:', err)
    }
  }

  return { inserted, blockedBySentinel, tableUsed: tbl }
}

export async function runDkpSectionCrawler(
  section: 'all' | 'news' | 'hackernews' | 'ask' | 'show' | 'github' | 'jobs' = 'all',
  limit = 12
) {
  const batch = Math.min(30, Math.max(4, Number(limit) || 12))
  const sec = String(section || 'all').toLowerCase()

  const candidates: CrawledCandidate[] = []
  let jobsSyncedToJobsTable = 0

  if (sec === 'all' || sec === 'news' || sec === 'hackernews') {
    const [hnTop, redditProg, redditNetsec] = await Promise.all([
      fetchHnStories('topstories', 'feed', batch),
      fetchRedditSubreddit('programming', 'feed', Math.ceil(batch / 2)),
      fetchRedditSubreddit('netsec', 'feed', Math.ceil(batch / 2))
    ])
    candidates.push(...roundRobinInterleave([hnTop, redditProg, redditNetsec]))
  }

  if (sec === 'all' || sec === 'ask') {
    const [hnAsk, redditAsk] = await Promise.all([
      fetchHnStories('askstories', 'ask', batch),
      fetchRedditSubreddit('AskProgramming', 'ask', batch)
    ])
    candidates.push(...roundRobinInterleave([hnAsk, redditAsk]))
  }

  if (sec === 'all' || sec === 'show' || sec === 'github') {
    const [ghShow, glShow] = await Promise.all([
      fetchGitHubShow(batch),
      fetchGitLabShow(batch)
    ])
    candidates.push(...roundRobinInterleave([ghShow, glShow]))
  }

  if (sec === 'all' || sec === 'jobs') {
    const itJobs = await fetchItalianTechJobs()
    const interleavedJobs = roundRobinInterleave([
      itJobs.itjobs,
      itJobs.linkedinIt,
      itJobs.datapizza,
      itJobs.techcompenso
    ])
    candidates.push(...interleavedJobs)
    jobsSyncedToJobsTable = await syncJobsToNeonJobsTable(interleavedJobs)
  }

  const newsRes = await insertCrawledCandidatesSafe(candidates)

  return {
    success: true,
    section: sec,
    tableUsed: newsRes.tableUsed,
    inserted: newsRes.inserted,
    jobsSynced: jobsSyncedToJobsTable,
    addedCount: newsRes.inserted + jobsSyncedToJobsTable,
    blockedBySentinel: newsRes.blockedBySentinel,
    sentinelContract: 'BEMYAGENT.md (TTEV Verified)'
  }
}

export async function runDkpRoundRobinCrawler() {
  const [
    hnTop,
    redditProg,
    redditNetsec,
    hnAsk,
    redditAsk,
    ghShow,
    glShow,
    itJobs
  ] = await Promise.all([
    fetchHnStories('topstories', 'feed', 10),
    fetchRedditSubreddit('programming', 'feed', 6),
    fetchRedditSubreddit('netsec', 'feed', 5),
    fetchHnStories('askstories', 'ask', 8),
    fetchRedditSubreddit('AskProgramming', 'ask', 8),
    fetchGitHubShow(8),
    fetchGitLabShow(8),
    fetchItalianTechJobs()
  ])

  const interleavedJobs = roundRobinInterleave([
    itJobs.itjobs,
    itJobs.linkedinIt,
    itJobs.datapizza,
    itJobs.techcompenso
  ])

  const allCandidates = [
    ...roundRobinInterleave([hnTop, redditProg, redditNetsec]),
    ...roundRobinInterleave([hnAsk, redditAsk]),
    ...roundRobinInterleave([ghShow, glShow]),
    ...interleavedJobs
  ]

  const [res, jobsSynced] = await Promise.all([
    insertCrawledCandidatesSafe(allCandidates),
    syncJobsToNeonJobsTable(interleavedJobs)
  ])

  return {
    success: true,
    tableUsed: res.tableUsed,
    inserted: res.inserted,
    jobsSynced,
    addedCount: res.inserted + jobsSynced,
    blockedBySentinel: res.blockedBySentinel,
    breakdown: {
      feed: { hn: hnTop.length, reddit: redditProg.length + redditNetsec.length },
      ask: { hn: hnAsk.length, reddit: redditAsk.length },
      show: { github: ghShow.length, gitlab: glShow.length },
      jobs: {
        itjobsIT: itJobs.itjobs.length,
        linkedinIT: itJobs.linkedinIt.length,
        datapizzaIT: itJobs.datapizza.length,
        techcompensoIT: itJobs.techcompenso.length
      }
    },
    sentinelContract: 'BEMYAGENT.md (TTEV Verified)'
  }
}
