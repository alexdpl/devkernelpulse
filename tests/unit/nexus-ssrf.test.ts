import { describe, expect, it } from 'vitest'
import type { LookupAddress } from 'node:dns'
import { isPublicInternetAddress, resolvePublicInternetAddress, createPinnedLookup, filterNexusRequestHeaders, redactNexusRequestHeaders } from '../../server/utils/nexusSsrfGuard'
import { runSentinelApiInspection } from '../../server/utils/dkpNexus'

describe('Nexus SSRF destination guard', () => {
  it.each([
    '0.0.0.0', '10.1.2.3', '100.64.0.1', '127.0.0.1', '169.254.169.254', '172.20.1.1',
    '192.168.1.1', '198.18.0.1', '224.0.0.1', '::', '::1', 'fc00::1', 'fe80::1', 'ff02::1',
    '2001:db8::1', '2002::1'
  ])('rejects non-public address %s', (address) => {
    expect(isPublicInternetAddress(address)).toBe(false)
  })

  it.each(['8.8.8.8', '1.1.1.1', '2606:4700:4700::1111'])('allows public address %s', (address) => {
    expect(isPublicInternetAddress(address)).toBe(true)
  })

  it('rejects a hostname if any DNS answer is non-public', async () => {
    const resolver = async () => [
      { address: '8.8.8.8', family: 4 },
      { address: '127.0.0.1', family: 4 }
    ] satisfies LookupAddress[]
    await expect(resolvePublicInternetAddress('mixed.example', resolver)).rejects.toThrow('non-public')
  })

  it('pins subsequent lookups to the validated public address', async () => {
    const address = { address: '8.8.8.8', family: 4 } satisfies LookupAddress
    const resolver = async () => [address]
    const resolved = await resolvePublicInternetAddress('public.example', resolver)
    const pinnedLookup = createPinnedLookup(resolved)
    await new Promise<void>((resolve, reject) => {
      pinnedLookup('public.example', { all: true }, (error, results) => {
        if (error) return reject(error)
        expect(results).toEqual([address])
        resolve()
      })
    })
  })

  it('does not forward caller cookies or DKP session tokens and redacts explicit credentials from history', () => {
    const headers = filterNexusRequestHeaders({
      Cookie: 'session=secret',
      'X-DKP-Token': 'session-secret',
      Authorization: 'Bearer upstream-token',
      'Content-Type': 'application/json'
    })
    expect(headers).toEqual({ Authorization: 'Bearer upstream-token', 'Content-Type': 'application/json' })
    expect(redactNexusRequestHeaders(headers).Authorization).toBe('[REDACTED]')
  })

  it('blocks high-risk Sentinel findings unconditionally', () => {
    const result = runSentinelApiInspection({ method: 'GET', url: 'http://10.1.2.3', headers: {} })
    expect(result.blocked).toBe(true)
    expect(result.findings.some((finding) => finding.code === 'SENTINEL_SSRF_PROBE')).toBe(true)
  })
})
