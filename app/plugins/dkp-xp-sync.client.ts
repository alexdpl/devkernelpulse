import { getDkpClientAuthHeaders } from '~/utils/dkpClientAuthHeaders'

export default defineNuxtPlugin((nuxtApp) => {
  function applyXpAcrossAllNuxtStates(xpValue: number, levelValue?: number, rankValue?: string) {
    if (typeof xpValue !== 'number' || Number.isNaN(xpValue)) return
    const computedLevel = levelValue ?? Math.max(1, Math.floor(xpValue / 250) + 1)
    const xpIntoLevel = xpValue % 250
    const levelProgressPct = Math.min(100, Math.max(0, Math.round((xpIntoLevel / 250) * 100)))
    const xpToNextLevel = 250 - xpIntoLevel
    const resolvedRank = rankValue || (xpValue >= 25000 ? 'S-TIER ARCHITECT' : 'KERNEL BUILDER')

    // 1. Aggiorna tutti i useState Nuxt condivisi (Navbar, Header, Dashboard, Profilo, Store)
    try {
      const stateMap = nuxtApp.payload?.state || {}
      for (const stateKey of Object.keys(stateMap)) {
        const val = stateMap[stateKey]
        if (stateKey.includes('global_xp') && typeof val === 'number') {
          stateMap[stateKey] = xpValue
          continue
        }
        if (val && typeof val === 'object') {
          if ('xp' in val || 'reputationTier' in val || 'pulseBalance' in val) {
            stateMap[stateKey] = {
              ...val,
              xp: xpValue,
              points: xpValue,
              level: computedLevel,
              reputationTier: resolvedRank,
              rank: resolvedRank
            }
          }
          if (val.user && typeof val.user === 'object' && ('xp' in val.user || 'id' in val.user)) {
            stateMap[stateKey] = {
              ...val,
              user: {
                ...val.user,
                xp: xpValue,
                points: xpValue,
                level: computedLevel,
                reputationTier: resolvedRank
              },
              ...(val.gamification
                ? {
                    gamification: {
                      ...val.gamification,
                      xp: xpValue,
                      level: computedLevel,
                      levelProgressPct,
                      xpToNextLevel,
                      rankTier: resolvedRank
                    }
                  }
                : {})
            }
          }
        }
      }
    } catch {}

    // 2. Aggiorna localStorage (dkp_session_user, dkp_user, user)
    try {
      for (const storageKey of ['dkp_session_user', 'dkp_user', 'user']) {
        const raw = localStorage.getItem(storageKey)
        if (!raw || !raw.trim().startsWith('{')) continue
        const parsed = JSON.parse(raw)
        if (!parsed || typeof parsed !== 'object') continue
        if (parsed.user && typeof parsed.user === 'object') {
          parsed.user.xp = xpValue
          parsed.user.points = xpValue
          parsed.user.level = computedLevel
          parsed.user.reputationTier = resolvedRank
        } else {
          parsed.xp = xpValue
          parsed.points = xpValue
          parsed.level = computedLevel
          parsed.reputationTier = resolvedRank
        }
        localStorage.setItem(storageKey, JSON.stringify(parsed))
      }
    } catch {}
  }

  function injectDkpHeadersIntoInit(headersInput: any): Headers {
    const merged = new Headers(headersInput || {})
    const authHeaders = getDkpClientAuthHeaders()
    for (const [k, v] of Object.entries(authHeaders)) {
      if (v && !merged.has(k)) {
        merged.set(k, v)
      }
    }
    return merged
  }

  // A) Interceptor globale su globalThis.$fetch (usato da Nexus API Explorer, useFetch, ecc.)
  if (typeof globalThis.$fetch === 'function' && !(globalThis.$fetch as any).__dkpAuthWrapped) {
    const baseFetch = globalThis.$fetch
    const wrappedFetch = baseFetch.create({
      onRequest({ request, options }) {
        const reqUrl = typeof request === 'string' ? request : String((request as any)?.url || '')
        if (reqUrl.includes('/api/')) {
          options.credentials = 'include'
          options.headers = injectDkpHeadersIntoInit(options.headers)
        }
      },
      onResponse({ request, response }) {
        const reqUrl = typeof request === 'string' ? request : String((request as any)?.url || '')
        if (reqUrl.includes('/api/') && response?._data) {
          const d = response._data
          if (d?.persisted && typeof d?.currentXp === 'number') {
            applyXpAcrossAllNuxtStates(d.currentXp, d.level, d.rankTier)
            refreshNuxtData().catch(() => null)
          } else if (d?.success && d?.authenticated && typeof d?.xp === 'number') {
            applyXpAcrossAllNuxtStates(d.xp, d.level, d.rankTier || d.rank)
          }
        }
      }
    })
    ;(wrappedFetch as any).__dkpAuthWrapped = true
    ;(globalThis as any).$fetch = wrappedFetch
  }

  // B) Interceptor globale su window.fetch (fallback per chiamate fetch native)
  if (typeof window !== 'undefined' && !(window as any).__dkpNativeFetchWrapped) {
    ;(window as any).__dkpNativeFetchWrapped = true
    const origNativeFetch = window.fetch.bind(window)
    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const reqUrl = typeof input === 'string' ? input : (input instanceof URL ? input.toString() : input.url)
      if (reqUrl.includes('/api/')) {
        const nextInit: RequestInit = { ...(init || {}), credentials: 'include' }
        nextInit.headers = injectDkpHeadersIntoInit(nextInit.headers)
        const res = await origNativeFetch(input, nextInit)
        if (res.ok) {
          res.clone().json().then((d: any) => {
            if (d?.persisted && typeof d?.currentXp === 'number') {
              applyXpAcrossAllNuxtStates(d.currentXp, d.level, d.rankTier)
              refreshNuxtData().catch(() => null)
            }
          }).catch(() => null)
        }
        return res
      }
      return origNativeFetch(input, init)
    }
  }

  async function syncAuthoritativeXpFromDb() {
    try {
      const res: any = await $fetch('/api/user/xp-sync', {
        query: { _t: Date.now() }
      }).catch(() => null)
      if (res?.success && res?.authenticated && typeof res?.xp === 'number') {
        applyXpAcrossAllNuxtStates(res.xp, res.level, res.rankTier || res.rank)
      }
    } catch {}
  }

  window.addEventListener('dkp:xp-updated', async (ev: any) => {
    const nextXp = Number(ev?.detail?.xp)
    if (!Number.isNaN(nextXp)) {
      applyXpAcrossAllNuxtStates(nextXp)
    }
    await syncAuthoritativeXpFromDb()
    try {
      await refreshNuxtData()
    } catch {}
  })

  nuxtApp.hook('app:mounted', () => {
    syncAuthoritativeXpFromDb()
  })

  nuxtApp.hook('page:finish', () => {
    syncAuthoritativeXpFromDb()
  })

  return {
    provide: {
      syncDkpXp: syncAuthoritativeXpFromDb
    }
  }
})
