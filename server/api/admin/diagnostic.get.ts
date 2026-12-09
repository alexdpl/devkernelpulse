// server/api/admin/diagnostic.get.ts
import { defineEventHandler, setResponseHeader } from 'h3'
import { sql } from 'drizzle-orm'
import os from 'node:os'
import { getDb } from '~~/server/utils/db'

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store, no-cache, must-revalidate')
  setResponseHeader(event, 'X-DKP-Version', 'v2.7.0-PURE-SQL-NEXT')

  const start = Date.now()
  const db = await getDb()
  let dbStatus = 'OFFLINE'
  let storiesCount = 0
  let threadsCount = 0
  let nodesCount = 0
  let usersCount = 0
  let blogCount = 0
  let tablesList: string[] = []

  if (db) {
    try {
      await db.execute(sql`SELECT 1 AS ping;`)
      dbStatus = 'CONNECTED'

      const tblRes = await db.execute(sql`
        SELECT table_name FROM information_schema.tables
        WHERE table_schema = 'public'
        ORDER BY table_name ASC;
      `).catch(() => null)
      tablesList = extractRows(tblRes).map((r: any) => String(r.table_name))

      const [sRes, tRes, nRes, uRes, bRes] = await Promise.all([
        db.execute(sql`SELECT COUNT(*)::int AS cnt FROM pulse_stories;`).catch(() => null),
        db.execute(sql`SELECT COUNT(*)::int AS cnt FROM node_posts;`).catch(() => null),
        db.execute(sql`SELECT COUNT(*)::int AS cnt FROM nodes;`).catch(() => null),
        db.execute(sql`SELECT COUNT(*)::int AS cnt FROM users;`).catch(() => null),
        db.execute(sql`SELECT COUNT(*)::int AS cnt FROM blog_posts;`).catch(() => null)
      ])

      storiesCount = Number(extractRows(sRes)[0]?.cnt || 0)
      threadsCount = Number(extractRows(tRes)[0]?.cnt || 0)
      nodesCount = Number(extractRows(nRes)[0]?.cnt || 0)
      usersCount = Number(extractRows(uRes)[0]?.cnt || 0)
      blogCount = Number(extractRows(bRes)[0]?.cnt || 0)
    } catch {
      dbStatus = 'ERROR'
    }
  }

  const mem = process.memoryUsage()
  const rssMb = Math.round(mem.rss / 1024 / 1024)
  const heapUsedMb = Math.round(mem.heapUsed / 1024 / 1024)
  const heapTotalMb = Math.round(mem.heapTotal / 1024 / 1024)
  const uptimeSec = Math.floor(process.uptime())
  const loadAvg = os.loadavg ? os.loadavg()[0] : 0

  const brevoKey = String(process.env.BREVO_API_KEY || process.env.NUXT_BREVO_API_KEY || '').trim()
  const openRouterKey = String(process.env.OPENROUTER_API_KEY || process.env.NUXT_OPENROUTER_API_KEY || '').trim()
  const stripeKey = String(process.env.STRIPE_SECRET_KEY || process.env.NUXT_STRIPE_SECRET_KEY || '').trim()

  return {
    success: true,
    version: 'v2.7.0-PURE-SQL-NEXT',
    checkedAt: new Date().toISOString(),
    latencyMs: Date.now() - start,
    dbStatus,
    tablesCount: tablesList.length,
    tables: tablesList,
    server: {
      rssMb,
      heapUsedMb,
      heapTotalMb,
      uptimeSec,
      cpuLoad: Number(loadAvg.toFixed(2)),
      platform: `${os.platform()} (${os.arch()})`,
      nodeVersion: process.version
    },
    runtime: {
      nodeVersion: process.version,
      env: process.env.NODE_ENV || 'production',
      hasBrevoKey: Boolean(brevoKey),
      hasOpenRouterKey: Boolean(openRouterKey),
      hasStripeKey: Boolean(stripeKey)
    },
    counts: {
      stories: storiesCount,
      threads: threadsCount,
      nodes: nodesCount,
      users: usersCount,
      blogPosts: blogCount
    }
  }
})
