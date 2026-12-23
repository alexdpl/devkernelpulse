// server/utils/trustedHost.ts
import { getRequestHeader, type H3Event } from 'h3'

const CANONICAL_ORIGIN = 'https://devkernelpulse.org'
const ALLOWED_ORIGIN_HOSTS = new Set([
  'devkernelpulse.org',
  'www.devkernelpulse.org'
])
const ALLOWED_DKP_HOSTS = new Set([
  'devkernelpulse.org',
  'www.devkernelpulse.org',
  'api.devkernelpulse.org',
  'mail.devkernelpulse.org'
])
const HOSTNAME_RE = /^[a-z0-9.-]+$/
const LOCAL_HOST_PORT_RE = /^(localhost|127\.0\.0\.1)(:\d{1,5})?$/

function readFirstForwardedHost(event: H3Event): string {
  const raw = String(
    getRequestHeader(event, 'x-forwarded-host') ||
    getRequestHeader(event, 'host') ||
    ''
  )
  return raw.split(',')[0]?.trim().toLowerCase() || ''
}

export function extractRequestHostname(event: H3Event): string {
  const first = readFirstForwardedHost(event)
  const hostname = first.replace(/:\d+$/, '')
  if (!hostname || !HOSTNAME_RE.test(hostname)) {
    return ''
  }
  return hostname
}

export function getTrustedHostname(event: H3Event): string | null {
  const hostname = extractRequestHostname(event)
  if (!hostname) return null

  if (ALLOWED_DKP_HOSTS.has(hostname)) {
    return hostname
  }

  if (process.env.NODE_ENV !== 'production' && (hostname === 'localhost' || hostname === '127.0.0.1')) {
    return hostname
  }

  return null
}

export function getTrustedOrigin(event: H3Event): string {
  const first = readFirstForwardedHost(event)
  const hostname = first.replace(/:\d+$/, '')

  if (hostname === 'www.devkernelpulse.org') {
    return 'https://www.devkernelpulse.org'
  }
  if (hostname === 'devkernelpulse.org' && ALLOWED_ORIGIN_HOSTS.has(hostname)) {
    return CANONICAL_ORIGIN
  }

  if (process.env.NODE_ENV !== 'production' && LOCAL_HOST_PORT_RE.test(first)) {
    const rawProto = String(getRequestHeader(event, 'x-forwarded-proto') || '').split(',')[0]?.trim().toLowerCase()
    const proto = rawProto === 'https' ? 'https' : 'http'
    return `${proto}://${first}`
  }

  return CANONICAL_ORIGIN
}
