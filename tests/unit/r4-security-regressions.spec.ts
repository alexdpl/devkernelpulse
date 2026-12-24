import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const mocks = vi.hoisted(() => {
  ;(globalThis as any).defineEventHandler = (fn: any) => fn
  ;(globalThis as any).setHeader = () => {}
  ;(globalThis as any).getQuery = (event: any) => event?.__query || {}
  ;(globalThis as any).getHeader = (event: any, name: string) => event?.node?.req?.headers?.[String(name || '').toLowerCase()]
  ;(globalThis as any).parseCookies = (event: any) => event?.__cookies || {}
  ;(globalThis as any).useRuntimeConfig = () => ({})
  ;(globalThis as any).computeDkpGamificationMeta = (xp: number) => ({ xp, level: Math.floor(xp / 250) + 1 })
  const state = {
    sessionUser: null as any,
    neonQuery: vi.fn(async () => [] as any[]),
    db: null as any,
    eqCalls: [] as Array<[any, any]>,
    inserted: [] as any[],
    updatedCount: 0,
    executedSql: [] as string[]
  }
  ;(globalThis as any).resolveAuthenticatedDkpUser = async () => state.sessionUser
  return state
})

vi.mock('h3', () => {
  const createError = (opts: any) => Object.assign(new Error(opts?.statusMessage || 'Error'), opts)
  return {
    defineEventHandler: (fn: any) => fn,
    createError,
    readBody: async (event: any) => event?.__body || {},
    getQuery: (event: any) => event?.__query || {},
    getHeader: (event: any, name: string) => event?.node?.req?.headers?.[String(name || '').toLowerCase()],
    getRequestHeader: (event: any, name: string) => event?.node?.req?.headers?.[String(name || '').toLowerCase()],
    parseCookies: (event: any) => event?.__cookies || {},
    setHeader: () => {}
  }
})

vi.mock('@neondatabase/serverless', () => ({
  neon: () => ({ query: mocks.neonQuery })
}))

vi.mock('drizzle-orm', () => ({
  eq: (col: any, val: any) => {
    mocks.eqCalls.push([col, val])
    return { col, val }
  },
  sql: Object.assign(
    (strings: TemplateStringsArray, ...vals: any[]) => ({ strings: Array.from(strings), vals }),
    { raw: (s: string) => s }
  )
}))

vi.mock('~~/server/utils/session', () => ({ extractDkpUserFromEvent: () => mocks.sessionUser }))
vi.mock('../../server/utils/session', () => ({ extractDkpUserFromEvent: () => mocks.sessionUser }))
vi.mock('~~/server/utils/db', () => ({ getDb: async () => mocks.db }))
vi.mock('~~/server/utils/dkpComments', async () => {
  return await vi.importActual('../../server/utils/dkpComments')
})
vi.mock('~~/server/utils/dkpAdsService', () => ({ DkpAdsService: { ensureSchema: vi.fn(async () => {}) } }))
vi.mock('~~/drizzle/schema', () => ({
  pulseChatMessages: { __tbl: 'pulseChatMessages' },
  users: { __tbl: 'users', id: 'users.id', username: 'users.username', xp: 'users.xp', level: 'users.level' },
  xpTransactions: { __tbl: 'xpTransactions' }
}))
vi.mock('ai', () => ({ generateText: vi.fn(async () => ({ text: 'Risposta mock' })) }))
vi.mock('~~/server/utils/aiRouter', () => ({ getSmartAIProvider: vi.fn(() => ({ executeWithFallback: vi.fn(async () => ({ text: 'Risposta mock', modelUsed: 'mock-model' })) })) }))

import { requireMailAdmin } from '../../server/utils/mail-auth'
import { parseSessionUser } from '../../server/utils/dkpComments'
import shortLinksGetHandler from '../../server/api/admin/short-links.get'
import adsPurchaseHandler from '../../server/api/ads/purchase.post'
import xpSyncHandler from '../../server/api/user/xp-sync.get'
import nexusSendHandler from '../../server/api/nexus/send.post'

function ev(opts: { body?: any; headers?: Record<string, string>; query?: Record<string, any>; cookies?: Record<string, string> } = {}) {
  return {
    __body: opts.body || {},
    __query: opts.query || {},
    __cookies: opts.cookies || {},
    node: { req: { headers: opts.headers || {} } }
  } as any
}

describe('R4b Security Hardening Regressions', () => {
  const prevMaster = process.env.DKP_ADMIN_MASTER_KEY
  const prevDbUrl = process.env.DATABASE_URL

  beforeEach(() => {
    process.env.DATABASE_URL = 'postgres://mock'
    process.env.DKP_ADMIN_MASTER_KEY = 'super-secret-master-key-1234'
    mocks.sessionUser = null
    mocks.neonQuery.mockReset()
    mocks.neonQuery.mockResolvedValue([])
    mocks.eqCalls.length = 0
    mocks.inserted.length = 0
    mocks.updatedCount = 0
    mocks.executedSql.length = 0
    mocks.db = {
      insert: (tbl: any) => ({
        values: async (val: any) => {
          mocks.inserted.push({ tbl: tbl?.__tbl, val })
          return []
        }
      }),
      update: () => ({
        set: () => ({
          where: () => ({
            returning: async () => {
              mocks.updatedCount += 1
              return [{ id: 77, xp: 145, level: 1 }]
            }
          })
        })
      }),
      execute: async (q: any) => {
        mocks.executedSql.push(JSON.stringify(q || ''))
        return { rows: [] }
      }
    }
  })

  afterEach(() => {
    if (prevMaster === undefined) delete process.env.DKP_ADMIN_MASTER_KEY
    else process.env.DKP_ADMIN_MASTER_KEY = prevMaster
    if (prevDbUrl === undefined) delete process.env.DATABASE_URL
    else process.env.DATABASE_URL = prevDbUrl
  })

  it('mail-auth rifiuta alexdpl user, email @devkernelpulse.org e master key corta; accetta admin e key >=16', () => {
    mocks.sessionUser = { id: 1, username: 'alexdpl', email: 'a@devkernelpulse.org', role: 'user' }
    expect(() => requireMailAdmin(ev())).toThrow()

    mocks.sessionUser = null
    process.env.DKP_ADMIN_MASTER_KEY = 'short'
    expect(() => requireMailAdmin(ev({ headers: { 'x-api-key': 'short' } }))).toThrow()

    process.env.DKP_ADMIN_MASTER_KEY = 'super-secret-master-key-1234'
    expect(requireMailAdmin(ev({ headers: { authorization: 'Bearer super-secret-master-key-1234' } }))?.role).toBe('SUPERADMIN')

    mocks.sessionUser = { id: 1, username: 'alexdpl', role: 'admin' }
    expect(requireMailAdmin(ev())?.role).toBe('admin')
  })

  it('short-links.get e ads/purchase bloccano alexdpl con role=user e accettano role=admin o masterKey valida', async () => {
    mocks.sessionUser = { id: 1, username: 'alexdpl', role: 'user' }
    await expect(shortLinksGetHandler(ev())).rejects.toMatchObject({ statusCode: 401 })
    await expect(adsPurchaseHandler(ev({ body: { title: 'Ad', targetUrl: 'https://example.com' } }))).rejects.toMatchObject({ statusCode: 403 })

    mocks.sessionUser = null
    await expect(shortLinksGetHandler(ev({ headers: { 'x-api-key': 'wrong-master-key-1234567' } }))).rejects.toMatchObject({ statusCode: 401 })
    const okRes: any = await shortLinksGetHandler(ev({ headers: { 'x-api-key': 'super-secret-master-key-1234' } }))
    expect(okRes).toBeDefined()
  })

  it('dkpComments.parseSessionUser riconosce admin e superadmin come isAdmin', () => {
    mocks.sessionUser = { id: 2, username: 'ops', role: 'superadmin' }
    expect(parseSessionUser(ev())?.isAdmin).toBe(true)
    mocks.sessionUser = { id: 3, username: 'mod', role: 'admin' }
    expect(parseSessionUser(ev())?.isAdmin).toBe(true)
    mocks.sessionUser = { id: 4, username: 'dev', role: 'user' }
    expect(parseSessionUser(ev())?.isAdmin).toBe(false)
  })

  it('xp-sync.get non esegue UPDATE su ?username= pubblico e non espone authProbe', async () => {
    mocks.neonQuery.mockResolvedValueOnce([{ id: 10, username: 'alice', user_xp: 100, wallet_xp: 250 }])
    const pubRes: any = await xpSyncHandler(ev({ query: { username: 'alice' } }))
    expect(pubRes.xp).toBe(250)
    expect(mocks.neonQuery).toHaveBeenCalledTimes(1)

    const anonRes: any = await xpSyncHandler(ev({ cookies: { dkp_user: 'alexdpl' } }))
    expect(anonRes.authenticated).toBe(false)
    expect(anonRes.authProbe).toBeUndefined()
  })

  it('nexus/send non assegna XP ad anonimi/spoofed body.username e usa sessionUser.id per utenti firmati', async () => {
    await nexusSendHandler(ev({
      body: { username: 'alexdpl', message: 'saas plugin vault sentinel openui sha-256 neon drizzle sql' },
      cookies: { dkp_session: encodeURIComponent(JSON.stringify({ username: 'alexdpl' })) }
    }))
    expect(mocks.updatedCount).toBe(0)
    expect(mocks.inserted.some((x) => x.tbl === 'xpTransactions')).toBe(false)

    mocks.sessionUser = { id: 77, username: 'marco', role: 'user' }
    await nexusSendHandler(ev({ body: { username: 'alexdpl', message: 'ciao vault' } }))
    expect(mocks.updatedCount).toBe(1)
    expect(mocks.eqCalls).toContainEqual(['users.id', 77])
    expect(mocks.eqCalls.some((c) => c[1] === 'alexdpl')).toBe(false)
    expect(mocks.executedSql.some((s) => s.includes('UPDATE wallet'))).toBe(true)
    expect(mocks.inserted.some((x) => x.tbl === 'xpTransactions')).toBe(true)
  })
})
