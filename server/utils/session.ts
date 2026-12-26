// server/utils/session.ts
import { getTrustedHostname } from '~~/server/utils/trustedHost'
import crypto from 'node:crypto'
import {
  type H3Event,
  parseCookies,
  getRequestHeader,
  setCookie,
  deleteCookie
} from 'h3'
import { resolveNormalizedRole, isServerSuperAdmin } from '~~/server/utils/rbac'

export interface DkpSessionUser {
  id: number
  username: string
  email?: string
  role: string
  isAdmin?: boolean
  avatarUrl?: string | null
  exp?: number
}

const SESSION_COOKIE_NAMES = ['dkp_session', 'dkp_token', 'auth_token', 'token', 'session'] as const
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7

function getSigningSecret(): string {
  let config: any = {}
  try {
    config = useRuntimeConfig()
  } catch {}

  const secret =
    config?.authSecret ||
    config?.jwtSecret ||
    process.env.NUXT_AUTH_SECRET ||
    process.env.AUTH_SECRET ||
    process.env.JWT_SECRET

  if (!secret || typeof secret !== 'string') {
    throw new Error('Secret di firma sessione non configurato (imposta NUXT_AUTH_SECRET o JWT_SECRET).')
  }

  return secret.trim()
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '')
}

function base64UrlDecode(input: string): string {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/')
  const padLength = (4 - (normalized.length % 4)) % 4
  return Buffer.from(normalized + '='.repeat(padLength), 'base64').toString('utf-8')
}

function safeTimingEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a)
  const bufB = Buffer.from(b)
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

export function signDkpSessionToken(user: Partial<DkpSessionUser> & Record<string, any>): string {
  const nowSec = Math.floor(Date.now() / 1000)
  const role = resolveNormalizedRole(user.role, user.username)

  const payload: DkpSessionUser = {
    id: Number(user.id),
    username: String(user.username || '').trim(),
    ...(user.email ? { email: String(user.email).trim() } : {}),
    role,
    isAdmin: isServerSuperAdmin({ role, username: user.username }),
    ...(user.avatarUrl || user.avatar ? { avatarUrl: String(user.avatarUrl || user.avatar) } : {}),
    exp: nowSec + SESSION_TTL_SECONDS
  }

  const encodedPayload = base64UrlEncode(JSON.stringify(payload))
  const signature = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encodedPayload)
    .digest('base64url')

  return `${encodedPayload}.${signature}`
}

function verifyAndDecodeToken(raw: string): DkpSessionUser | null {
  if (!raw || typeof raw !== 'string') return null
  const trimmed = raw.trim()
  const secret = getSigningSecret()
  const parts = trimmed.split('.')

  if (parts.length === 2 && parts[0] && parts[1]) {
    const [encodedPayload, providedSig] = parts
    const expectedSig = crypto
      .createHmac('sha256', secret)
      .update(encodedPayload)
      .digest('base64url')

    if (!safeTimingEqual(providedSig, expectedSig)) {
      return null
    }

    try {
      const parsed = JSON.parse(base64UrlDecode(encodedPayload))
      if (!parsed || typeof parsed !== 'object' || !parsed.id || !parsed.username) return null
      const nowSec = Math.floor(Date.now() / 1000)
      const expNum = Number(parsed.exp)
      if (!Number.isFinite(expNum) || expNum <= nowSec) return null
      const role = resolveNormalizedRole(parsed.role, parsed.username)
      return {
        id: Number(parsed.id),
        username: String(parsed.username),
        email: parsed.email ? String(parsed.email) : undefined,
        role,
        isAdmin: isServerSuperAdmin({ role, username: parsed.username }),
        avatarUrl: parsed.avatarUrl || null,
        exp: parsed.exp ? Number(parsed.exp) : undefined
      }
    } catch {
      return null
    }
  }

  if (parts.length === 3 && parts[0] && parts[1] && parts[2]) {
    const [headerB64, payloadB64, providedSig] = parts
    const signingInput = `${headerB64}.${payloadB64}`
    const expectedSig = crypto
      .createHmac('sha256', secret)
      .update(signingInput)
      .digest('base64url')

    if (!safeTimingEqual(providedSig, expectedSig)) {
      return null
    }

    try {
      const parsed = JSON.parse(base64UrlDecode(payloadB64))
      if (!parsed || typeof parsed !== 'object' || !parsed.id || !parsed.username) return null
      const nowSec = Math.floor(Date.now() / 1000)
      const expNum = Number(parsed.exp)
      if (!Number.isFinite(expNum) || expNum <= nowSec) return null
      const role = resolveNormalizedRole(parsed.role, parsed.username)
      return {
        id: Number(parsed.id),
        username: String(parsed.username),
        email: parsed.email ? String(parsed.email) : undefined,
        role,
        isAdmin: isServerSuperAdmin({ role, username: parsed.username }),
        avatarUrl: parsed.avatarUrl || null,
        exp: parsed.exp ? Number(parsed.exp) : undefined
      }
    } catch {
      return null
    }
  }

  return null
}

export interface DkpAuthResult {
  user: DkpSessionUser
  source: 'bearer' | 'header' | 'cookie'
}

export function extractDkpAuthFromEvent(event: H3Event): DkpAuthResult | null {
  try {
    const authHeader = getRequestHeader(event, 'authorization') || ''
    if (authHeader.toLowerCase().startsWith('bearer ')) {
      const bearerToken = authHeader.slice(7).trim()
      const decodedBearer = verifyAndDecodeToken(bearerToken)
      if (decodedBearer) return { user: decodedBearer, source: 'bearer' }
    }

    const customHeaderToken = getRequestHeader(event, 'x-dkp-token') || ''
    if (customHeaderToken) {
      const decodedHeader = verifyAndDecodeToken(customHeaderToken)
      if (decodedHeader) return { user: decodedHeader, source: 'header' }
    }

    const cookies = parseCookies(event)
    for (const cookieName of SESSION_COOKIE_NAMES) {
      const rawCookie = cookies[cookieName]
      if (!rawCookie) continue
      const decoded = verifyAndDecodeToken(rawCookie)
      if (decoded) return { user: decoded, source: 'cookie' }
    }
  } catch {}
  return null
}

export function extractDkpUserFromEvent(event: H3Event): DkpSessionUser | null {
  return extractDkpAuthFromEvent(event)?.user || null
}

export function isProductionDkpHost(event: H3Event): boolean {
  const trustedHost = getTrustedHostname(event)
  return Boolean(trustedHost && trustedHost !== 'localhost' && trustedHost !== '127.0.0.1')
}

export function syncCrossSubdomainSessionCookie(event: H3Event, tokenOrUser: string | Record<string, any>): void {
  const token = typeof tokenOrUser === 'string' ? tokenOrUser : signDkpSessionToken(tokenOrUser)
  const isProdDomain = isProductionDkpHost(event)

  const cookieOpts: any = {
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
    sameSite: 'lax',
    secure: isProdDomain,
    httpOnly: true
  }
  if (isProdDomain) {
    cookieOpts.domain = '.devkernelpulse.org'
  }

  setCookie(event, 'dkp_session', token, cookieOpts)
  // Solo dkp_session HttpOnly: revoca eventuale vecchio cookie dkp_token leggibile da JS
  const clearLegacyOpts: any = { path: '/' }
  if (isProdDomain) clearLegacyOpts.domain = '.devkernelpulse.org'
  deleteCookie(event, 'dkp_token', clearLegacyOpts)
  deleteCookie(event, 'dkp_token', { path: '/' })
}

export function clearCrossSubdomainSessionCookie(event: H3Event): void {
  const isProdDomain = isProductionDkpHost(event)
  const baseOpts: any = { path: '/' }
  if (isProdDomain) baseOpts.domain = '.devkernelpulse.org'

  for (const name of SESSION_COOKIE_NAMES) {
    deleteCookie(event, name, baseOpts)
    deleteCookie(event, name, { path: '/' })
  }
}
