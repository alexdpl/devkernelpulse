// app/middleware/admin.ts
import { canAccessAdminPath, getRoleHomeRoute, isStaffRole } from '~/utils/rbac'

export default defineNuxtRouteMiddleware((to) => {
  if (import.meta.server) return

  const userState = useState<any>('user', () => null)
  const dkpUserState = useState<any>('dkp_user', () => null)

  let currentUser = userState.value || dkpUserState.value

  if (!currentUser && typeof localStorage !== 'undefined') {
    try {
      const raw = localStorage.getItem('dkp_session_user') || localStorage.getItem('dkp_user') || localStorage.getItem('user')
      if (raw) {
        currentUser = JSON.parse(raw)
        userState.value = currentUser
      }
    } catch {}
  }

  if (!to.path.startsWith('/admin')) return

  if (!currentUser || !isStaffRole(currentUser?.role, currentUser?.username)) {
    return navigateTo('/')
  }

  if (!canAccessAdminPath(to.path, currentUser?.role, currentUser?.username)) {
    return navigateTo(getRoleHomeRoute(currentUser?.role, currentUser?.username))
  }
})
