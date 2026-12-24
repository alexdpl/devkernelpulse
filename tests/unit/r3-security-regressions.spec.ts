import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const mocks = vi.hoisted(() => {
  const storeMap = new Map<string, any>()
  ;(globalThis as any).defineEventHandler = (fn: any) => fn
  ;(globalThis as any).getMethod = (event: any) => event?.__method || 'GET'
  ;(globalThis as any).readBody = async (event: any) => event?.__body || {}
  ;(globalThis as any).createError = (opts: any) => Object.assign(new Error(opts?.statusMessage || 'Error'), opts)
  ;(globalThis as any).useStorage = (ns: string) => ({
    getItem: async (k: string) => storeMap.get(ns + ':' + k),
    setItem: async (k: string, v: any) => { storeMap.set(ns + ':' + k, v) }
  })
  return {
    sessionUser: null as any,
    db: null as any,
    superAdmin: false,
    grantUserXp: vi.fn(async () => ({ xp_balance: 200 })),
    neonQuery: vi.fn(async () => []),
    storeMap
  }
})

vi.mock('h3', () => {
  const createError = (opts: any) => Object.assign(new Error(opts?.statusMessage || 'Error'), opts)
  return {
    defineEventHandler: (fn: any) => fn,
    createError,
    readBody: async (event: any) => event.__body || {},
    setResponseStatus: (event: any, code: number) => { event.__status = code },
    setResponseHeader: () => {},
    setResponseHeaders: () => {},
    getHeader: (event: any, name: string) => event?.node?.req?.headers?.[String(name || '').toLowerCase()],
    getCookie: (event: any, name: string) => event?.__cookies?.[name],
    parseCookies: (event: any) => event?.__cookies || {},
    getQuery: (event: any) => event?.__query || {},
    getMethod: (event: any) => event?.__method || 'GET'
  }
})

vi.mock('@neondatabase/serverless', () => ({
  neon: () => ({ query: mocks.neonQuery })
}))

vi.mock('~~/server/utils/db', () => ({ getDb: async () => mocks.db }))
vi.mock('~~/server/utils/session', () => ({ extractDkpUserFromEvent: () => mocks.sessionUser }))
vi.mock('~~/server/utils/rbac', () => ({ isServerSuperAdmin: () => mocks.superAdmin }))
vi.mock('~~/server/utils/dkpGamification', () => ({
  grantUserXp: mocks.grantUserXp,
  ensureDkpGamificationSchema: vi.fn(async () => {}),
  ensureUserWallet: vi.fn(async () => null)
}))
vi.mock('~~/server/utils/sanitizer', async () => {
  return await vi.importActual('../../server/utils/sanitizer')
})
vi.mock('~~/server/db/schema', () => ({
  posts: { id: 'id' },
  users: { id: 'id', xp: 'xp' },
  xpTransactions: { id: 'id', userId: 'userId' }
}))



import { redeemBountyReward } from '../../server/utils/dkpGamification'
import { resolveNormalizedRole, isServerSuperAdmin } from '../../server/utils/rbac'
import { resolveAuthenticatedDkpUser } from '../../server/utils/dkpXpAuth'
import awardHandler from '../../server/api/user/xp/award.post'
import historyHandler from '../../server/api/user/xp/history.get'
import statsHandler from '../../server/api/user/xp/stats.get'
import gamificationHandler from '../../server/api/user/gamification.get'
import nodesActivityHandler from '../../server/api/user/nodes/activity.get'
import nodesIndexHandler from '../../server/api/user/nodes/index.get'
import submitPostHandler from '../../server/api/posts/submit.post'
import vaultAuditsHandler from '../../server/api/vault/audits'
import vaultPocHandler from '../../server/api/vault/poc'

function ev(opts: {
  method?: string
  body?: any
  cookies?: Record<string, string>
  headers?: Record<string, string>
  query?: Record<string, any>
} = {}) {
  return {
    __method: opts.method || 'GET',
    __body: opts.body || {},
    __cookies: opts.cookies || {},
    __query: opts.query || {},
    __status: 200,
    context: {},
    node: { req: { headers: opts.headers || {} } }
  } as any
}

describe('R3 & R3b Security & Bounty Split Regressions', () => {
  const prevDbUrl = process.env.DATABASE_URL

  beforeEach(() => {
    process.env.DATABASE_URL = 'postgres://mock'
    mocks.sessionUser = null
    mocks.db = { execute: vi.fn(async () => ({ rows: [] })) }
    mocks.superAdmin = false
    mocks.grantUserXp.mockClear()
    mocks.neonQuery.mockReset()
    mocks.neonQuery.mockResolvedValue([])
    mocks.storeMap.clear()
  })

  afterEach(() => {
    if (prevDbUrl === undefined) delete process.env.DATABASE_URL
    else process.env.DATABASE_URL = prevDbUrl
  })

  it('award.post.ts rifiuta anonimi (401) e non-admin (403) ignorando cookie dkp_user', async () => {
    await expect(awardHandler(ev({ method: 'POST', body: { amount: 99999, action: 'hack' }, cookies: { dkp_user: 'alexdpl' } }))).rejects.toMatchObject({ statusCode: 401 })
    mocks.sessionUser = { id: 12, username: 'bob', role: 'user' }
    await expect(awardHandler(ev({ method: 'POST', body: { amount: 500, action: 'hack' } }))).rejects.toMatchObject({ statusCode: 403 })
  })

  it('award.post.ts consente superadmin e invoca grantUserXp', async () => {
    mocks.sessionUser = { id: 1, username: 'admin', role: 'admin' }
    mocks.superAdmin = true
    const res: any = await awardHandler(ev({ method: 'POST', body: { userId: 7, amount: 50, action: 'bonus' } }))
    expect(res.success).toBe(true)
    expect(mocks.grantUserXp).toHaveBeenCalledWith(mocks.db, expect.objectContaining({ userId: 7, points: 50, sourceType: 'admin' }))
  })

  it('history.get.ts rifiuta anonimi (401) e stats/gamification non interrogano il DB per cookie dkp_user', async () => {
    const e1 = ev({ cookies: { dkp_user: 'alexdpl' } })
    const hRes: any = await historyHandler(e1)
    expect(e1.__status).toBe(401)
    expect(hRes.success).toBe(false)

    const sRes: any = await statsHandler(ev({ cookies: { dkp_user: 'alexdpl' } }))
    expect(sRes.authenticated).toBe(false)
    expect(mocks.db.execute).not.toHaveBeenCalled()

    const gRes: any = await gamificationHandler(ev({ cookies: { dkp_user: 'alexdpl' } }))
    expect(gRes.data.xp).toBe(0)
    expect(mocks.db.execute).not.toHaveBeenCalled()
  })

  it('nodes/activity e nodes/index non ricadono su userId=1 ne accettano cookie non firmati', async () => {
    const aRes: any = await nodesActivityHandler(ev({ cookies: { dkp_session: JSON.stringify({ id: 1 }), dkp_user_id: '1' } }))
    expect(aRes.authenticated).toBe(false)
    expect(aRes.data.threads).toEqual([])
    expect(mocks.db.execute).not.toHaveBeenCalled()

    const iRes: any = await nodesIndexHandler(ev({ cookies: { dkp_session: JSON.stringify({ id: 1 }), user_id: '1' } }))
    expect(iRes.authenticated).toBe(false)
    expect(iRes.threads).toEqual([])
    expect(mocks.db.execute).not.toHaveBeenCalled()
  })

  it('submit.post.ts rifiuta anonimi (401) e sanitizza URL javascript: per utenti autenticati', async () => {
    const anon = ev({ method: 'POST', body: { title: 'Test post', author: 'alexdpl' }, cookies: { dkp_user: 'alexdpl' } })
    const r1: any = await submitPostHandler(anon)
    expect(anon.__status).toBe(401)
    expect(r1.success).toBe(false)

    mocks.sessionUser = { id: 42, username: 'alice', role: 'user' }
    let insertedPost: any = null
    mocks.db = {
      select: () => ({ from: () => ({ where: () => ({ limit: async () => [{ id: 42, username: 'alice' }] }) }) }),
      insert: () => ({
        values: (v: any) => {
          if (v?.title) insertedPost = v
          return { returning: async () => [{ id: 9, ...v }] }
        }
      }),
      update: () => ({ set: () => ({ where: async () => ({}) }) }),
      execute: vi.fn(async () => ({ rows: [] }))
    }
    const r2: any = await submitPostHandler(ev({ method: 'POST', body: { title: 'Titolo valido', url: 'javascript:alert(1)', text: 'corpo', author: 'alexdpl' } }))
    expect(r2.success).toBe(true)
    expect(insertedPost.userId).toBe(42)
    expect(insertedPost.url).toBeNull()
  })

  it('vault/audits.ts e vault/poc.ts bloccano anonimi e isolano lo storage su sessionUser.id', async () => {
    await expect(vaultAuditsHandler(ev({ method: 'GET' }))).rejects.toMatchObject({ statusCode: 401 })
    await expect(vaultPocHandler(ev({ method: 'POST', body: { repo: 'a/b', hash: 'abc' } }))).rejects.toMatchObject({ statusCode: 401 })

    mocks.sessionUser = { id: 99, username: 'carol' }
    await vaultAuditsHandler(ev({ method: 'POST', body: { targetFile: 'x.ts', score: 92 } }))
    await vaultPocHandler(ev({ method: 'POST', body: { repo: 'carol/repo', hash: '0xdeadbeef' } }))
    expect(mocks.storeMap.has('db:vault:audits:user:alexdpl')).toBe(false)
    expect(mocks.storeMap.has('db:vault:poc:user:alexdpl')).toBe(false)
    expect(mocks.storeMap.get('db:vault:audits:user:99')).toHaveLength(1)
    expect(mocks.storeMap.get('db:vault:poc:user:99')).toHaveLength(1)
  })

  it('rbac.ts non concede superadmin in base allo username alexdpl', () => {
    expect(resolveNormalizedRole('user', 'alexdpl')).toBe('user')
    expect(isServerSuperAdmin({ username: 'alexdpl', role: 'user' })).toBe(false)
    expect(isServerSuperAdmin({ username: 'alexdpl', role: 'admin' })).toBe(true)
  })

  it('dkpXpAuth.ts rifiuta cookie dkp_session/dkp_user non firmati, JWT non verificato e header x-dkp-user', async () => {
    const fakeJwtPayload = Buffer.from(JSON.stringify({ id: 1 })).toString('base64url')
    const forged = ev({
      cookies: {
        dkp_session: encodeURIComponent(JSON.stringify({ id: 1 })),
        dkp_user: 'alexdpl'
      },
      headers: {
        authorization: `Bearer hdr.${fakeJwtPayload}.sig`,
        'x-dkp-user': 'alexdpl'
      }
    })
    const id = await resolveAuthenticatedDkpUser(forged)
    expect(id).toBeNull()
    expect(mocks.neonQuery).not.toHaveBeenCalled()
  })

  it('redeemBountyReward usa dkp_reward_items, blocca doppi riscatti (409) e fa rollback se saldo insufficiente', async () => {
    const queries: string[] = []
    const makeDb = (opts: { reserveOk: boolean; deductOk: boolean }) => ({
      execute: vi.fn(async (q: any) => {
        const s = JSON.stringify(q || '')
        queries.push(s)
        if (s.includes('FROM dkp_reward_items')) {
          return { rows: [{ id: 5, title: 'Test Perk', cost_amount: 100, currency: 'PULSE', badge_slug: null }] }
        }
        if (s.includes('FROM users')) {
          return { rows: [{ id: 7, xp: 0, pulse_balance: opts.deductOk ? 200 : 10 }] }
        }
        if (s.includes('SELECT * FROM wallet')) {
          return { rows: [{ user_id: 7, xp_balance: 0, pulse_balance: opts.deductOk ? 200 : 10 }] }
        }
        if (s.includes('INSERT INTO user_bounties')) {
          return { rows: opts.reserveOk ? [{ id: 321 }] : [] }
        }
        if (s.includes('UPDATE wallet')) {
          return { rows: opts.deductOk ? [{ xp_balance: 0, earned_xp: 0, purchased_xp: 0, pulse_balance: 100 }] : [] }
        }
        return { rows: [] }
      })
    })

    const dup = await redeemBountyReward(makeDb({ reserveOk: false, deductOk: true }), { userId: 7, bountyId: 5 })
    expect(dup.statusCode).toBe(409)
    expect(queries.some((s) => s.includes('FROM dkp_bounties'))).toBe(false)

    queries.length = 0
    const low = await redeemBountyReward(makeDb({ reserveOk: true, deductOk: false }), { userId: 7, bountyId: 5 })
    expect(low.statusCode).toBe(400)
    expect(queries.some((s) => s.includes('DELETE FROM user_bounties'))).toBe(true)
  })
})
