// app/composables/useDkpLevel.ts
import { computed, isRef } from 'vue'

export interface DkpPerkTier {
  level: number
  minXp: number
  maxXp: number | null
  rankTitle: string
  perkTitle: string
  apiRateLimit: string
  badgeTone: 'slate' | 'emerald' | 'cyan' | 'violet' | 'amber'
}

export const DKP_LEVEL_TIERS: DkpPerkTier[] = [
  {
    level: 1,
    minXp: 0,
    maxXp: 499,
    rankTitle: 'KERNEL INITIATE',
    perkTitle: 'Gateway Base + Community Feed',
    apiRateLimit: '60 req/min',
    badgeTone: 'slate'
  },
  {
    level: 2,
    minXp: 500,
    maxXp: 1999,
    rankTitle: 'VERIFIED BUILDER',
    perkTitle: 'SHA-256 Vault Notary + SAST Base',
    apiRateLimit: '150 req/min',
    badgeTone: 'emerald'
  },
  {
    level: 3,
    minXp: 2000,
    maxXp: 4999,
    rankTitle: 'CORE PIONEER',
    perkTitle: 'Custom Sub-Nodes + Priority Crawler',
    apiRateLimit: '300 req/min',
    badgeTone: 'cyan'
  },
  {
    level: 4,
    minXp: 5000,
    maxXp: 9999,
    rankTitle: 'PULSE ARCHITECT',
    perkTitle: 'Sentinel Gemini 2.5 Pro + Bounty Boost',
    apiRateLimit: '600 req/min',
    badgeTone: 'violet'
  },
  {
    level: 5,
    minXp: 10000,
    maxXp: null,
    rankTitle: 'S-TIER SOVEREIGN',
    perkTitle: 'Zero-Fee Vault + Sovereign Council',
    apiRateLimit: 'Unlimited Edge',
    badgeTone: 'amber'
  }
]

export function computeDkpLevelFromXp(rawXp: number) {
  const xp = Math.max(0, Math.floor(Number(rawXp) || 0))
  let current = DKP_LEVEL_TIERS[0]
  for (const tier of DKP_LEVEL_TIERS) {
    if (xp >= tier.minXp) {
      current = tier
    }
  }

  const nextTier = DKP_LEVEL_TIERS.find((t) => t.level === current.level + 1) || null
  const progressPercent = nextTier
    ? Math.min(100, Math.max(4, Math.round(((xp - current.minXp) / (nextTier.minXp - current.minXp)) * 100)))
    : 100

  return {
    xp,
    level: current.level,
    rankTitle: current.rankTitle,
    perkTitle: current.perkTitle,
    apiRateLimit: current.apiRateLimit,
    badgeTone: current.badgeTone,
    nextLevelXp: nextTier ? nextTier.minXp : current.minXp,
    xpToNextLevel: nextTier ? Math.max(0, nextTier.minXp - xp) : 0,
    progressPercent
  }
}

export function useDkpLevel() {
  const state = useState('dkp-unified-gamification-state', () => ({
    xp: 0,
    pulseBalance: 0,
    badges: [] as string[],
    lastFetchedAt: 0,
    isLoading: false
  }))

  const auth: any = typeof useAuthCore === 'function' ? useAuthCore() : null
  const authUser = computed(() => {
    if (!auth) return null
    if (isRef(auth.currentUser)) return auth.currentUser.value
    if (isRef(auth.user)) return auth.user.value
    return auth.currentUser || auth.user || null
  })

  const effectiveXp = computed(() => {
    if (state.value.xp > 0) return state.value.xp
    return Number(authUser.value?.xp ?? 0)
  })

  const levelMeta = computed(() => computeDkpLevelFromXp(effectiveXp.value))

  async function syncLevelState(force = false) {
    if (!import.meta.client) return
    const now = Date.now()
    if (!force && state.value.isLoading) return
    if (!force && now - state.value.lastFetchedAt < 10000) return

    state.value.isLoading = true
    state.value.lastFetchedAt = now

    try {
      const syncRes: any = await $fetch('/api/user/xp-sync').catch(() => null)
      if (syncRes?.success && typeof syncRes.xp === 'number') {
        state.value.xp = Number(syncRes.xp)
        if (typeof syncRes.pulseBalance === 'number') {
          state.value.pulseBalance = Number(syncRes.pulseBalance)
        }
        return
      }

      const gamRes: any = await $fetch('/api/user/gamification').catch(() => null)
      if (gamRes?.success && gamRes?.data) {
        state.value.xp = Number(gamRes.data.xp ?? 0)
        state.value.pulseBalance = Number(gamRes.data.pulseBalance ?? 0)
        if (Array.isArray(gamRes.data.badges)) {
          state.value.badges = gamRes.data.badges
        }
      }
    } finally {
      state.value.isLoading = false
    }
  }

  return {
    xp: effectiveXp,
    level: computed(() => levelMeta.value.level),
    rankTitle: computed(() => levelMeta.value.rankTitle),
    perkTitle: computed(() => levelMeta.value.perkTitle),
    apiRateLimit: computed(() => levelMeta.value.apiRateLimit),
    nextLevelXp: computed(() => levelMeta.value.nextLevelXp),
    xpToNextLevel: computed(() => levelMeta.value.xpToNextLevel),
    progressPercent: computed(() => levelMeta.value.progressPercent),
    pulseBalance: computed(() => state.value.pulseBalance),
    badges: computed(() => state.value.badges),
    tiers: DKP_LEVEL_TIERS,
    syncLevelState
  }
}