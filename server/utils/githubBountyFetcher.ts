// server/utils/githubBountyFetcher.ts
export interface NormalizedBountyItem {
  github_issue_id: string
  repo_name: string
  title: string
  url: string
  reward_pulse: number
  reward_xp: number
  difficulty: 'Easy' | 'Medium' | 'Hard' | 'Expert'
  tags: string[]
  source: 'github' | 'dkp'
  status: 'open' | 'claimed' | 'completed'
}

function classifyIssue(labels: string[], commentsCount: number): {
  difficulty: NormalizedBountyItem['difficulty']
  rewardPulse: number
  rewardXp: number
  tags: string[]
} {
  const lower = labels.map((l) => l.toLowerCase())
  const joined = lower.join(' ')
  const cleanTags = labels
    .map((l) => l.trim().replace(/\s+/g, '-').toLowerCase())
    .filter((l) => l.length > 0 && l.length <= 24)
    .slice(0, 4)

  const tags = cleanTags.length > 0 ? cleanTags : ['open-source']

  if (/security|cve|sast|crypto|kernel|rust|wasm|audit/.test(joined)) {
    return { difficulty: 'Expert', rewardPulse: 280 + Math.min(commentsCount * 5, 70), rewardXp: 250, tags }
  }
  if (/bug|perf|performance|database|sql|postgres|regression|critical/.test(joined)) {
    return { difficulty: 'Hard', rewardPulse: 180 + Math.min(commentsCount * 4, 60), rewardXp: 175, tags }
  }
  if (/enhancement|feature|api|vue|nuxt|typescript|help wanted/.test(joined)) {
    return { difficulty: 'Medium', rewardPulse: 110 + Math.min(commentsCount * 3, 30), rewardXp: 100, tags }
  }
  return { difficulty: 'Easy', rewardPulse: 50 + Math.min(commentsCount * 2, 25), rewardXp: 50, tags }
}

export async function fetchGitHubBounties(limit = 15): Promise<NormalizedBountyItem[]> {
  try {
    const orgFilter = process.env.DKP_GITHUB_ORG?.trim()
    const baseQuery = orgFilter
      ? `org:${orgFilter} is:open is:issue`
      : 'label:"good first issue" is:open is:issue language:typescript language:javascript language:vue'

    const query = encodeURIComponent(baseQuery)
    const headers: Record<string, string> = {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'DevKernelPulse-Bounty-Engine/2.8'
    }
    const token = process.env.GITHUB_TOKEN?.trim()
    if (token) {
      headers.Authorization = `Bearer ${token}`
    }

    const response: any = await $fetch(
      `https://api.github.com/search/issues?q=${query}&sort=updated&order=desc&per_page=${limit}`,
      { headers }
    )

    return (response?.items || []).map((item: any) => {
      const repoUrlParts = String(item.repository_url || '').split('/')
      const repoName =
        repoUrlParts.length >= 2
          ? `${repoUrlParts[repoUrlParts.length - 2]}/${repoUrlParts[repoUrlParts.length - 1]}`
          : 'devkernelpulse/community'

      const labelNames: string[] = Array.isArray(item.labels)
        ? item.labels.map((l: any) => String(l?.name || l || '')).filter(Boolean)
        : []

      const { difficulty, rewardPulse, rewardXp, tags } = classifyIssue(
        labelNames,
        Number(item.comments || 0)
      )

      return {
        github_issue_id: String(item.id),
        repo_name: repoName,
        title: String(item.title || 'Open-Source Issue'),
        url: String(item.html_url || ''),
        reward_pulse: rewardPulse,
        reward_xp: rewardXp,
        difficulty,
        tags,
        source: 'github',
        status: 'open'
      }
    })
  } catch (error) {
    console.error('Errore recupero GitHub Bounties:', error)
    return []
  }
}