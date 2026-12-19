import { getRoleHomeRoute } from '~/utils/rbac'
// app/composables/useAuthCore.ts
import { ref, computed, useState, useRouter } from '#imports'

export interface DkpUser {
  id: number
  username: string
  email: string
  role: string
  avatar?: string
  bio?: string
  reputation?: number
  xp?: number
  level?: number
  rankTier?: string
  provider?: 'local' | 'github' | 'google' | 'linkedin' | 'gitlab' | 'discord' | 'bitbucket'
}

const currentUser = ref<DkpUser | null>(null)
const isAuthModalOpen = ref(false)

export function getDkpAuthToken(): string {
  // Autenticazione gestita solo tramite cookie HttpOnly dkp_session (nessun token leggibile da JS)
  return ''
}


let __dkpXpListenerBound = false

export async function syncUserXp() {
  if (!import.meta.client || !currentUser.value) return null
  try {
    const res: any = await $fetch('/api/user/xp-sync', { credentials: 'include' }).catch(() => null)
    if (res?.success && typeof res.xp === 'number' && currentUser.value) {
      currentUser.value = {
        ...currentUser.value,
        xp: res.xp,
        reputation: res.xp,
        level: res.level,
        rankTier: res.rankTier
      }
      localStorage.setItem('dkp_session_user', JSON.stringify(currentUser.value))
      return res
    }
  } catch {}
  return null
}

export function useAuthCore() {
  if (import.meta.client && !__dkpXpListenerBound && typeof window !== 'undefined') {
    __dkpXpListenerBound = true
    window.addEventListener('dkp:xp_updated', () => { syncUserXp() })
  }
  const isAuthenticated = computed(() => !!currentUser.value)
  const authTab = useState<'login' | 'register'>('dkp_auth_tab', () => 'login')

  async function initAuth() {
    if (!import.meta.client) return

    try {
      localStorage.removeItem('dkp_auth_token')
      const data = await $fetch<{ authenticated: boolean; user: DkpUser | null }>('/api/auth/me', {
        credentials: 'include'
      })

      if (data?.authenticated && data?.user) {
        if (data.user.username?.toLowerCase() === 'alexdpl' && !data.user.avatar) {
          data.user.avatar = 'https://github.com/alexdpl.png'
        }
        currentUser.value = data.user
        localStorage.setItem('dkp_session_user', JSON.stringify(data.user))
        return
      }

      if (data && data.authenticated === false) {
        currentUser.value = null
        localStorage.removeItem('dkp_session_user')
        localStorage.removeItem('dkp_auth_token')
        return
      }
    } catch {
      // Fallback offline su cache locale solo in caso di errore di rete
    }

    if (!currentUser.value) {
      const savedUser = localStorage.getItem('dkp_session_user')
      if (savedUser) {
        try {
          const parsed = JSON.parse(savedUser)
          if (parsed.username?.toLowerCase() === 'alexdpl' && !parsed.avatar) {
            parsed.avatar = 'https://github.com/alexdpl.png'
          }
          currentUser.value = parsed
          syncUserXp()
        } catch {
          localStorage.removeItem('dkp_session_user')
        }
      }
    }
  }

  function openAuthModal(tab: 'login' | 'register' = 'login') {
    authTab.value = tab
    isAuthModalOpen.value = true
  }

  function closeAuthModal() {
    isAuthModalOpen.value = false
  }

  async function login(usernameOrEmail: string, password?: string) {
    const isAlexAdmin =
      usernameOrEmail.toLowerCase() === 'alexdpl' ||
      usernameOrEmail.toLowerCase() === 'admin' ||
      usernameOrEmail.toLowerCase().includes('alexdpl')

    const res = await $fetch<{ success: boolean; user: DkpUser; token?: string }>('/api/auth/login', {
      method: 'POST',
      body: { username: usernameOrEmail, password }
    })

    if (!res?.success || !res?.user) {
      throw new Error('Autenticazione fallita')
    }

    const userData: DkpUser = {
      ...res.user,
      avatar: res.user.avatar || (isAlexAdmin ? 'https://github.com/alexdpl.png' : undefined)
    }

    currentUser.value = userData
    if (import.meta.client) {
      try {
        const currentPath = window.location.pathname || '/'
        const targetRoute = getRoleHomeRoute(userData.role, userData.username)
        if (currentPath === '/' || currentPath === '/login' || currentPath.startsWith('/admin') || currentPath.startsWith('/user/dashboard')) {
          const router = useRouter()
          if (currentPath !== targetRoute) {
            void router.push(targetRoute)
          }
        }
      } catch {}
    }

    if (import.meta.client) {
      localStorage.setItem('dkp_session_user', JSON.stringify(userData))
      localStorage.removeItem('dkp_auth_token')
    }

    closeAuthModal()

    const router = useRouter()
    if (userData.role === 'admin' || userData.username === 'alexdpl') {
      await router.push('/admin')
    } else {
      await router.push('/user/dashboard')
    }

    return userData
  }

  async function register(username: string, email: string, password?: string) {
    return await login(username || email, password)
  }

  async function logout() {
    currentUser.value = null
    if (import.meta.client) {
      localStorage.removeItem('dkp_session_user')
      localStorage.removeItem('dkp_auth_token')
    }
    await $fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }).catch(() => {})
    const router = useRouter()
    await router.push('/')
  }

  return {
    currentUser,
    isAuthenticated,
    isAuthModalOpen,
    authTab,
    initAuth,
    openAuthModal,
    closeAuthModal,
    login,
    register,
    logout
  }
}

if (import.meta.client && !(window as any).__dkpXpListenerBound_useAuthCore_ts) {
  ;(window as any).__dkpXpListenerBound_useAuthCore_ts = true
  window.addEventListener('dkp:xp-updated', async (ev: any) => {
    const nextXp = Number(ev?.detail?.xp)
    if (Number.isNaN(nextXp)) return
    try {
      const gXp = useState<number>('dkp_global_xp')
      if (gXp) gXp.value = nextXp
      for (const k of ['dkp_user', 'user']) {
        const st = useState<any>(k)
        if (st?.value && typeof st.value === 'object') {
          st.value = { ...st.value, xp: nextXp }
        }
      }
      if (typeof user !== 'undefined' && user && typeof user === 'object' && 'value' in user && user.value) {
        user.value = { ...user.value, xp: nextXp }
      }
      if (typeof currentUser !== 'undefined' && currentUser && typeof currentUser === 'object' && 'value' in currentUser && currentUser.value) {
        currentUser.value = { ...currentUser.value, xp: nextXp }
      }
      if (typeof profile !== 'undefined' && profile && typeof profile === 'object' && 'value' in profile && profile.value) {
        profile.value = { ...profile.value, xp: nextXp }
      }
      if (typeof refreshUser === 'function') await refreshUser().catch(() => null)
      if (typeof fetchUser === 'function') await fetchUser().catch(() => null)
      if (typeof loadProfile === 'function') await loadProfile().catch(() => null)
    } catch {}
  })
}
