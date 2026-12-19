import { lookup } from 'node:dns/promises'
import type { LookupAddress } from 'node:dns'
import type { LookupFunction } from 'node:net'
import { isIP } from 'node:net'

const blockedIpv4Ranges = [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
  ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24],
  ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4]
] as const

const blockedRequestHeaders = new Set([
  'cookie', 'cookie2', 'proxy-authorization', 'x-dkp-token', 'x-dkp-user', 'host',
  'content-length', 'transfer-encoding', 'connection', 'proxy-connection', 'keep-alive',
  'upgrade', 'te', 'trailer'
])

const sensitiveRequestHeaders = /^(authorization|proxy-authorization|cookie|cookie2|x-api-key|x-dkp-token)$/i

function ipv4ToNumber(address: string): number | null {
  const octets = address.split('.')
  if (octets.length !== 4 || octets.some((octet) => !/^\d{1,3}$/.test(octet))) return null
  const values = octets.map(Number)
  if (values.some((value) => value > 255)) return null
  return values.reduce((value, octet) => ((value << 8) | octet) >>> 0, 0)
}

function isInIpv4Range(address: string, range: string, prefixLength: number): boolean {
  const value = ipv4ToNumber(address)
  const network = ipv4ToNumber(range)
  if (value === null || network === null) return false
  const mask = prefixLength === 0 ? 0 : (0xffffffff << (32 - prefixLength)) >>> 0
  return (value & mask) === (network & mask)
}

function expandIpv6(address: string): number[] | null {
  const halves = (address.toLowerCase().split('%')[0] || '').split('::')
  if (halves.length > 2) return null
  const parseHalf = (half: string): number[] | null => {
    if (!half) return []
    const groups = half.split(':')
    if (groups.some((group) => !/^[0-9a-f]{1,4}$/.test(group))) return null
    return groups.map((group) => Number.parseInt(group, 16))
  }
  const left = parseHalf(halves[0] || '')
  const right = parseHalf(halves[1] || '')
  if (!left || !right) return null
  if (halves.length === 1) return left.length === 8 ? left : null
  const missingGroups = 8 - left.length - right.length
  if (missingGroups < 1) return null
  return [...left, ...Array<number>(missingGroups).fill(0), ...right]
}

export function isPublicInternetAddress(address: string): boolean {
  const family = isIP(address)
  if (family === 4) {
    return !blockedIpv4Ranges.some(([range, prefix]) => isInIpv4Range(address, range, prefix))
  }
  if (family !== 6) return false
  const groups = expandIpv6(address)
  if (!groups || groups.length !== 8) return false
  const first = groups[0]
  const second = groups[1]
  if (first === undefined || second === undefined) return false
  const isGlobalUnicast = first >= 0x2000 && first <= 0x3fff
  const isIetfSpecialPurpose = first === 0x2001 && second <= 0x01ff
  const isDocumentationOrTransition =
    (first === 0x2001 && second === 0x0db8) || first === 0x2002 || first === 0x3ffe || first === 0x3fff
  return isGlobalUnicast && !isIetfSpecialPurpose && !isDocumentationOrTransition
}

export async function resolvePublicInternetAddress(
  hostname: string,
  resolver: (hostname: string, options: { all: true; verbatim: true }) => Promise<LookupAddress[]> =
    (host, options) => lookup(host, options)
): Promise<LookupAddress> {
  const unwrappedHostname = hostname.replace(/^\[|\]$/g, '')
  const literalFamily = isIP(unwrappedHostname)
  const addresses = literalFamily
    ? [{ address: unwrappedHostname, family: literalFamily }]
    : await resolver(unwrappedHostname, { all: true, verbatim: true })
  if (addresses.length === 0 || addresses.some(({ address }) => !isPublicInternetAddress(address))) {
    throw new Error('Destination resolves to a non-public IP address')
  }
  const firstAddress = addresses[0]
  if (!firstAddress) throw new Error('Destination did not resolve to an IP address')
  return firstAddress
}

export function createPinnedLookup(address: LookupAddress): LookupFunction {
  return (_hostname, options, callback) => {
    if (options && typeof options === 'object' && options.all) {
      callback(null, [{ address: address.address, family: address.family }])
    } else {
      callback(null, address.address, address.family)
    }
  }
}

export function filterNexusRequestHeaders(headers: Record<string, unknown>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(headers)
      .filter(([name, value]) => !blockedRequestHeaders.has(name.toLowerCase()) && value !== undefined && value !== null)
      .map(([name, value]) => [name, String(value)])
  )
}

export function redactNexusRequestHeaders(headers: Record<string, string>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(headers).map(([name, value]) => [name, sensitiveRequestHeaders.test(name) ? '[REDACTED]' : value])
  )
}
