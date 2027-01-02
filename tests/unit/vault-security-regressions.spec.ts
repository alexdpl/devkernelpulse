import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const root = process.cwd()
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8')

describe('Vault Security Regressions', () => {
  const vaultSrc = read('server/api/user/vault.ts')

  it('requires authentication and removes userId 1 fallback', () => {
    expect(vaultSrc).not.toContain('sessionUser?.id || 1')
    expect(vaultSrc).not.toContain('actorUserId || 1')
    expect(vaultSrc).toContain('event.context.apiKey')
    expect(vaultSrc).toContain('statusCode: 401')
    expect(vaultSrc).toContain('isServerSuperAdmin')
  })

  it('prevents cross-user IDOR and validates positive int32 userId', () => {
    expect(vaultSrc).toContain('parsePositiveInt32')
    expect(vaultSrc).toContain('statusCode: 400')
    expect(vaultSrc).toContain('statusCode: 403')
    expect(vaultSrc).toContain('explicitUserId !== actor.actorUserId')
  })

  it('propagates DB errors on GET instead of masking them as empty success', () => {
    expect(vaultSrc).not.toMatch(/VAULT GET ERROR[\s\S]{0,160}success:\s*true/)
  })

  it('caps title/code sizes and sanitizes toolType and sastStatus', () => {
    expect(vaultSrc).toContain('MAX_VAULT_TITLE_LEN = 200')
    expect(vaultSrc).toContain('MAX_VAULT_CODE_LEN = 100000')
    expect(vaultSrc).toContain('SAFE_TOOL_TYPE_RE')
    expect(vaultSrc).toContain('ALLOWED_SAST_STATUS')
    expect(vaultSrc).toContain("sastVerification: 'client_declared'")
  })

  it('deduplicates (user_id, hash) and caps daily XP awards', () => {
    expect(vaultSrc).toContain('alreadyNotarized: true')
    expect(vaultSrc).toContain('MAX_VAULT_XP_PER_24H = 5')
    expect(vaultSrc).toContain("INTERVAL '24 hours'")
  })

  it('removes userId || 1 fallback from web callers', () => {
    expect(read('app/pages/tools/cli-toolkit.vue')).not.toContain('currentUser.value?.id || 1')
    expect(read('app/pages/tools/openui-studio.vue')).not.toContain('currentUser.value?.id || 1')
  })
})
