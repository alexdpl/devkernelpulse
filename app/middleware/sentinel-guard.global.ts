// app/middleware/sentinel-guard.global.ts
import { canAccessAdminPath, getRoleHomeRoute, isStaffRole } from '~/utils/rbac'

export default defineNuxtRouteMiddleware((to) => {
  const isAdminRoute = to.path.startsWith('/admin')
  const isUserRoute = to.path.startsWith('/user') || to.path.startsWith('/dashboard')

  if (!isAdminRoute && !isUserRoute) return

  if (/^\/user\/[^/]+$/.test(to.path) && to.path !== '/user/dashboard' && to.path !== '/user/ads') {
    return
  }

  const auth: any = useAuthCore() || {}
  const user = isRef(auth.currentUser)
    ? auth.currentUser.value
    : auth.currentUser || (isRef(auth.user) ? auth.user.value : auth.user) || null

  const isAuth = isRef(auth.isAuthenticated)
    ? Boolean(auth.isAuthenticated.value)
    : Boolean(auth.isAuthenticated)

  if (!isAuth && !user?.id) {
    if (import.meta.client) {
      $fetch('/api/security/captcha', {
        method: 'POST',
        body: { action: 'challenge' }
      }).catch(() => null)
    }

    const wantsApi = to.fullPath.includes('tab=api')
    return navigateTo({
      path: '/login',
      query: {
        redirect: to.fullPath,
        ...(wantsApi ? { mode: 'register', plan: 'free' } : {})
      }
    })
  }

  if (isAdminRoute) {
    if (!isStaffRole(user?.role, user?.username)) {
      return navigateTo({
        path: '/user/dashboard',
        query: { sentinel: 'insufficient_clearance' }
      })
    }
    if (!canAccessAdminPath(to.path, user?.role, user?.username)) {
      return navigateTo(getRoleHomeRoute(user?.role, user?.username))
    }
  }
})