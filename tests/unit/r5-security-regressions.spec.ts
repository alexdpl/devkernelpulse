import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const mocks = vi.hoisted(() => {
  const storeMap = new Map<string, any>()
  ;(globalThis as any).useStorage = (ns: string) => ({
    getItem: async (k: string) => storeMap.get(ns + ':' + k),
    setItem: async (k: string, v: any) => { storeMap.set(ns + ':' + k, v) }
  })
  return {
    sessionUser: null as any,
    storeMap
  }
})

vi.mock('h3', () => {
  const createError = (opts: any) => Object.assign(new Error(opts?.statusMessage || 'Error'), opts)
  return {
    defineEventHandler: (fn: any) => fn,
    createError,
    getMethod: (event: any) => event?.__method || 'GET',
    readBody: async (event: any) => event?.__body || {},
    getQuery: (event: any) => event?.__query || {},
    getHeader: (event: any, name: string) => event?.node?.req?.headers?.[String(name || '').toLowerCase()],
    getRequestPath: (event: any) => event?.__path || '/'
  }
})

vi.mock('~~/server/utils/session', () => ({
  extractDkpUserFromEvent: () => mocks.sessionUser,
  extractDkpAuthFromEvent: () => (mocks.sessionUser ? { user: mocks.sessionUser, source: 'cookie' as const } : null)
}))

import snippetsHandler from '../../server/api/vault/snippets'
import authMiddleware from '../../server/middleware/auth'

function ev(opts: {
  method?: string
  path?: string
  body?: any
  query?: Record<string, any>
  headers?: Record<string, string>
} = {}) {
  return {
    __method: opts.method || 'GET',
    __path: opts.path || '/',
    __body: opts.body || {},
    __query: opts.query || {},
    context: {},
    node: { req: { headers: opts.headers || {} } }
  } as any
}

describe('R5 Final Security Regressions', () => {
  const prevCron = process.env.CRON_SECRET
  const prevApiKey = process.env.API_KEY

  beforeEach(() => {
    mocks.sessionUser = null
    mocks.storeMap.clear()
    process.env.CRON_SECRET = 'cron-secret-value-123456'
    process.env.API_KEY = 'legacy-api-key-value-123456'
  })

  afterEach(() => {
    if (prevCron === undefined) delete process.env.CRON_SECRET
    else process.env.CRON_SECRET = prevCron
    if (prevApiKey === undefined) delete process.env.API_KEY
    else process.env.API_KEY = prevApiKey
  })

  it('vault/snippets rifiuta anonimi su GET/POST/DELETE e isola lo storage per sessionUser.id', async () => {
    await expect(snippetsHandler(ev({ method: 'GET' }))).rejects.toMatchObject({ statusCode: 401 })
    await expect(snippetsHandler(ev({ method: 'POST', body: { name: 'a', code: 'b' } }))).rejects.toMatchObject({ statusCode: 401 })
    await expect(snippetsHandler(ev({ method: 'DELETE', query: { id: 'snip-1' } }))).rejects.toMatchObject({ statusCode: 401 })

    mocks.sessionUser = { id: 55, username: 'elena' }
    const postRes: any = await snippetsHandler(ev({ method: 'POST', body: { name: '  Guard  ', code: 'const x = 1', language: 'TS' } }))
    expect(postRes.success).toBe(true)
    expect(mocks.storeMap.has('db:vault:snippets:user:alexdpl')).toBe(false)
    expect(mocks.storeMap.get('db:vault:snippets:user:55')).toHaveLength(1)

    await expect(snippetsHandler(ev({ method: 'POST', body: { name: '   ', code: '   ' } }))).rejects.toMatchObject({ statusCode: 400 })

    const delRes: any = await snippetsHandler(ev({ method: 'DELETE', query: { id: postRes.snippet.id } }))
    expect(delRes.success).toBe(true)
    expect(mocks.storeMap.get('db:vault:snippets:user:55')).toHaveLength(0)
  })

  it('middleware/auth protegge /api/cron/* e API_KEY legacy con confronto timing-safe', () => {
    expect(() => authMiddleware(ev({ path: '/api/cron/sweep' }))).toThrow()
    expect(() => authMiddleware(ev({ path: '/api/cron/sweep', headers: { 'x-cron-secret': 'wrong-secret-value-1234' } }))).toThrow()
    expect(() => authMiddleware(ev({ path: '/api/cron/sweep', headers: { 'x-cron-secret': 'cron-secret-value-123456' } }))).not.toThrow()
    expect(() => authMiddleware(ev({ path: '/api/cron/sweep', headers: { authorization: 'Bearer cron-secret-value-123456' } }))).not.toThrow()

    expect(() => authMiddleware(ev({ path: '/api/legacy/ping', headers: { 'x-api-key': 'bad' } }))).toThrow()
    expect(() => authMiddleware(ev({ path: '/api/legacy/ping', headers: { 'x-api-key': 'legacy-api-key-value-123456' } }))).not.toThrow()
  })
})
