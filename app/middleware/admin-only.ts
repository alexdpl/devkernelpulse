// app/middleware/admin-only.ts
import { canAccessAdminPath, getRoleHomeRoute, isStaffRole } from '~/utils/rbac'

export default defineNuxtRouteMiddleware(async (to) => {
  if (import.meta.server) return

  const userState = useState<any>('user', () => null)
  const dkpUserState = useState<any>('dkp_user', () => null)

  // Verifica sempre la sessione lato server tramite cookie HttpOnly dkp_session (zero trust localStorage/cookie JS)
  const res: any = await $fetch('/api/auth/me', { credentials: 'include' }).catch(() => null)
  const currentUser = res?.authenticated && res?.user
    ? res.user
    : (res?.data?.user || null)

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
