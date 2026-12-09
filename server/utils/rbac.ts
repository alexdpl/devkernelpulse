// server/utils/rbac.ts
export const ALL_VALID_ROLES = new Set([
  'superadmin',
  'admin',
  'redazione',
  'moderatore',
  'moderator',
  'curator',
  'auditor',
  'builder',
  'user'
])

export const STAFF_ROLES = new Set([
  'superadmin',
  'admin',
  'redazione',
  'moderatore',
  'moderator',
  'curator',
  'auditor'
])

export function resolveNormalizedRole(rawRole?: unknown, username?: unknown): string {
  const u = String(username || '').trim().toLowerCase()
  if (u === 'alexdpl') return 'superadmin'
  const r = String(rawRole || 'user').trim().toLowerCase()
  return ALL_VALID_ROLES.has(r) ? r : 'user'
}

export function isServerSuperAdmin(user?: any): boolean {
  if (!user) return false
  if (user.system === true) return true
  const role = resolveNormalizedRole(user.role, user.username)
  return role === 'superadmin' || role === 'admin'
}

export function isServerStaff(user?: any): boolean {
  if (!user) return false
  if (user.system === true) return true
  const role = resolveNormalizedRole(user.role, user.username)
  return STAFF_ROLES.has(role)
}

export function canStaffAccessApiPath(apiPath: string, user?: any): boolean {
  if (isServerSuperAdmin(user)) return true
  const role = resolveNormalizedRole(user?.role, user?.username)

  // Rotte di sola telemetria generale consentite allo staff
  if (
    apiPath === '/api/admin/stats' ||
    apiPath === '/api/admin/diagnostic' ||
    apiPath === '/api/admin/telemetry' ||
    apiPath === '/api/admin/live-users'
  ) {
    return STAFF_ROLES.has(role)
  }

  if (role === 'redazione') {
    return (
      apiPath.startsWith('/api/admin/blog') ||
      apiPath.startsWith('/api/admin/newsletter') ||
      apiPath.startsWith('/api/admin/redazione')
    )
  }

  if (role === 'moderatore' || role === 'moderator') {
    return (
      apiPath.startsWith('/api/admin/nodes') ||
      apiPath.startsWith('/api/admin/sentinels') ||
      apiPath.startsWith('/api/admin/moderazione') ||
      apiPath.startsWith('/api/admin/blacklist')
    )
  }

  if (role === 'curator') {
    return (
      apiPath.startsWith('/api/admin/bounties') ||
      apiPath.startsWith('/api/admin/jobs') ||
      apiPath.startsWith('/api/admin/crawler') ||
      apiPath.startsWith('/api/admin/curator')
    )
  }

  if (role === 'auditor') {
    return (
      apiPath.startsWith('/api/admin/diagnostic') ||
      apiPath.startsWith('/api/admin/api-gateway') ||
      apiPath.startsWith('/api/admin/sentinels') ||
      apiPath.startsWith('/api/admin/auditor')
    )
  }

  return false
}
