// server/utils/clientIp.ts
import { isIP } from 'node:net'
import type { H3Event } from 'h3'

function isPlausibleIp(value: string): boolean {
  if (!value || value.length > 64) return false
  return isIP(value) !== 0
}

function readHeader(event: any, name: string): string {
  const lower = name.toLowerCase()
  const nodeHeaders = event?.node?.req?.headers
  if (nodeHeaders) {
    const raw = nodeHeaders[lower] ?? nodeHeaders[name]
    if (Array.isArray(raw)) return raw.join(', ').trim()
    if (typeof raw === 'string') return raw.trim()
  }
  const webHeaders = event?.headers
  if (webHeaders && typeof webHeaders.get === 'function') {
    const val = webHeaders.get(lower)
    if (typeof val === 'string') return val.trim()
  }
  return ''
}

/**
 * Estrae l'IP client fidato evitando lo spoofing del primo hop di X-Forwarded-For.
 * Su Google Cloud Run / GFE l'IP reale viene accodato a destra.
 * Configurabile tramite DKP_TRUSTED_PROXY_HOPS (default: 1).
 */
export function getTrustedClientIp(event: H3Event): string {
  const rawHops = Number.parseInt(String(process.env.DKP_TRUSTED_PROXY_HOPS || '1'), 10)
  const trustedHops = Number.isFinite(rawHops) && rawHops >= 1 ? rawHops : 1

  const xff = readHeader(event, 'x-forwarded-for')
  if (xff) {
    const hops = xff
      .split(',')
      .map((h) => h.trim())
      .filter((h) => isPlausibleIp(h))
    if (hops.length > 0) {
      return hops[Math.max(0, hops.length - trustedHops)]
    }
  }

  const xRealIp = readHeader(event, 'x-real-ip')
  if (isPlausibleIp(xRealIp)) return xRealIp

  const remoteAddr = String(event?.node?.req?.socket?.remoteAddress || '').trim()
  if (isPlausibleIp(remoteAddr)) return remoteAddr

  return '127.0.0.1'
}
