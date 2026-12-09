// app/middleware/admin-only.ts
import { canAccessAdminPath, getRoleHomeRoute, isStaffRole } from '~/utils/rbac'

export default defineNuxtRouteMiddleware(async (to) => {
  if (import.meta.server) return

  const userState = useState<any>('user', () => null)
  const dkpUserState = useState<any>('dkp_user', () => null)

  function parseClientToken(raw: unknown): any | null {
    if (!raw) return null
    if (typeof raw === 'object') return (raw as any).user || raw
    if (typeof raw !== 'string') return null

    const str = raw.trim()
    try {
      const decoded = decodeURIComponent(str)
      if (decoded.startsWith('{')) {
        const parsed = JSON.parse(decoded)
        return parsed?.user || parsed
      }
    } catch {}

    const parts = str.split('.')
    if ((parts.length === 2 || parts.length === 3) && parts[0]) {
      const payloadPart = parts.length === 3 ? parts[1] : parts[0]
      try {
        const b64 = payloadPart.replace(/-/g, '+').replace(/_/g, '/')
        const parsed = JSON.parse(atob(b64))
        return parsed?.user || parsed
      } catch {}
    }
    return null
  }

  let currentUser = userState.value || dkpUserState.value

  if (!currentUser) {
    for (const cookieName of ['dkp_session', 'dkp_token', 'auth_token', 'token']) {
      const c = useCookie<any>(cookieName)
      currentUser = parseClientToken(c.value)
      if (currentUser) break
    }
  }

  if (!currentUser && typeof localStorage !== 'undefined') {
    for (const key of ['dkp_session_user', 'dkp_user', 'user', 'dkp_auth', 'auth_user']) {
      try {
        const raw = localStorage.getItem(key)
        currentUser = parseClientToken(raw)
        if (currentUser) break
      } catch {}
    }
  }

  if (!currentUser) {
    const res: any = await $fetch('/api/auth/me', { credentials: 'include' }).catch(() => null)
    currentUser = res?.user || res?.data?.user || null
  }

  if (currentUser && typeof currentUser === 'object') {
    userState.value = currentUser
    dkpUserState.value = currentUser
  }

  if (!currentUser || !isStaffRole(currentUser?.role, currentUser?.username)) {
    return navigateTo('/user/dashboard?sentinel=insufficient_clearance')
  }

  if (!canAccessAdminPath(to.path, currentUser?.role, currentUser?.username)) {
    return navigateTo(getRoleHomeRoute(currentUser?.role, currentUser?.username))
  }
})
