// app/utils/rbac.ts
export type DkpRole =
  | 'SUPERADMIN'
  | 'ADMIN'
  | 'REDAZIONE'
  | 'MODERATORE'
  | 'MODERATOR'
  | 'CURATOR'
  | 'AUDITOR'
  | 'BUILDER'
  | 'USER'

export interface RoleMeta {
  code: DkpRole
  label: string
  badgeText: string
  icon: string
  homeRoute: string
  badgeClasses: string
  description: string
}

export const DKP_ROLES_META: Record<string, RoleMeta> = {
  SUPERADMIN: {
    code: 'SUPERADMIN',
    label: 'SuperAdmin Root',
    badgeText: 'SUPERADMIN',
    icon: '👑',
    homeRoute: '/admin',
    badgeClasses: 'bg-amber-500/20 text-amber-300 border-amber-400/60 shadow-[0_0_10px_rgba(245,158,11,0.2)]',
    description: 'Controllo totale Kernel v2.7, RBAC, Sentinel Network, Mail, Shop e Infrastruttura.'
  },
  ADMIN: {
    code: 'ADMIN',
    label: 'Admin Root',
    badgeText: 'ADMIN',
    icon: '👑',
    homeRoute: '/admin',
    badgeClasses: 'bg-amber-500/20 text-amber-300 border-amber-400/60',
    description: 'Amministratore completo della piattaforma DevKernelPulse.'
  },
  REDAZIONE: {
    code: 'REDAZIONE',
    label: 'Redazione & Editorial',
    badgeText: 'REDAZIONE',
    icon: '✍️',
    homeRoute: '/admin/redazione',
    badgeClasses: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/60',
    description: 'Gestione articoli Editorial Hub, bozze tecniche, newsletter e comunicati.'
  },
  MODERATORE: {
    code: 'MODERATORE',
    label: 'Moderatore Community',
    badgeText: 'MODERATORE',
    icon: '🛡️',
    homeRoute: '/admin/moderazione',
    badgeClasses: 'bg-violet-500/20 text-violet-300 border-violet-400/60',
    description: 'Moderazione Nodi, discussioni, commenti, segnalazioni e Sentinel alerts.'
  },
  MODERATOR: {
    code: 'MODERATOR',
    label: 'Moderatore Community',
    badgeText: 'MODERATORE',
    icon: '🛡️',
    homeRoute: '/admin/moderazione',
    badgeClasses: 'bg-violet-500/20 text-violet-300 border-violet-400/60',
    description: 'Moderazione Nodi, discussioni e commenti community.'
  },
  CURATOR: {
    code: 'CURATOR',
    label: 'Ecosystem Curator',
    badgeText: 'CURATOR',
    icon: '💠',
    homeRoute: '/admin/curator',
    badgeClasses: 'bg-cyan-500/20 text-cyan-300 border-cyan-400/60',
    description: 'Cura Tech Jobs, Bounties, feed Crawler AI e progetti Show/Ask in evidenza.'
  },
  AUDITOR: {
    code: 'AUDITOR',
    label: 'Security & Vault Auditor',
    badgeText: 'AUDITOR',
    icon: '🔍',
    homeRoute: '/admin/auditor',
    badgeClasses: 'bg-sky-500/20 text-sky-300 border-sky-400/60',
    description: 'Verifica integrità SHA-256 Vault, audit API Gateway, Diagnostica e log Sentinel.'
  },
  BUILDER: {
    code: 'BUILDER',
    label: 'Verified Builder',
    badgeText: 'BUILDER',
    icon: '⚡',
    homeRoute: '/user/dashboard',
    badgeClasses: 'bg-teal-500/15 text-teal-300 border-teal-400/40',
    description: 'Sviluppatore verificato con accesso completo agli strumenti e Vault.'
  },
  USER: {
    code: 'USER',
    label: 'Community Dev',
    badgeText: 'DEV',
    icon: '💻',
    homeRoute: '/user/dashboard',
    badgeClasses: 'bg-slate-800/90 text-slate-300 border-slate-700',
    description: 'Membro standard della community DevKernelPulse.'
  }
}

export function normalizeDkpRole(rawRole?: string | null, username?: string | null): DkpRole {
  const u = String(username || '').trim().toLowerCase()
  if (u === 'alexdpl') return 'SUPERADMIN'
  const r = String(rawRole || 'USER').trim().toUpperCase()
  if (r in DKP_ROLES_META) return r as DkpRole
  return 'USER'
}

export function getRoleMeta(rawRole?: string | null, username?: string | null): RoleMeta {
  const norm = normalizeDkpRole(rawRole, username)
  return DKP_ROLES_META[norm] || DKP_ROLES_META.USER
}

export function isStaffRole(rawRole?: string | null, username?: string | null): boolean {
  const norm = normalizeDkpRole(rawRole, username)
  return ['SUPERADMIN', 'ADMIN', 'REDAZIONE', 'MODERATORE', 'MODERATOR', 'CURATOR', 'AUDITOR'].includes(norm)
}

export function isSuperAdminRole(rawRole?: string | null, username?: string | null): boolean {
  const norm = normalizeDkpRole(rawRole, username)
  return norm === 'SUPERADMIN' || norm === 'ADMIN'
}

export function getRoleHomeRoute(rawRole?: string | null, username?: string | null): string {
  return getRoleMeta(rawRole, username).homeRoute
}

export function canAccessAdminPath(path: string, rawRole?: string | null, username?: string | null): boolean {
  const norm = normalizeDkpRole(rawRole, username)
  if (norm === 'SUPERADMIN' || norm === 'ADMIN') return true

  const allowedByRole: Record<string, string[]> = {
    REDAZIONE: ['/admin/redazione', '/admin/blog', '/admin/newsletter'],
    MODERATORE: ['/admin/moderazione', '/admin/nodes', '/admin/sentinels'],
    MODERATOR: ['/admin/moderazione', '/admin/nodes', '/admin/sentinels'],
    CURATOR: ['/admin/curator', '/admin/bounties', '/admin/jobs', '/admin/crawler'],
    AUDITOR: ['/admin/auditor', '/admin/telemetry', '/admin/diagnostic', '/admin/api-gateway', '/admin/sentinels']
  }

  const prefixes = allowedByRole[norm]
  if (!prefixes) return false
  return prefixes.some((p) => path === p || path.startsWith(`${p}/`))
}
