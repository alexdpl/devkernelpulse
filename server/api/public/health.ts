// server/api/public/health.ts
import { defineEventHandler, setResponseHeader, setResponseStatus } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store, no-cache, must-revalidate')

  let dbStatus: 'CONNECTED' | 'DISCONNECTED' = 'DISCONNECTED'
  let dbLatencyMs: number | null = null

  try {
    const db = await getDb()
    if (!db) throw new Error('Database non disponibile')
    const t0 = performance.now()
    await db.execute(sql`SELECT 1`)
    dbLatencyMs = Math.max(0, Math.round(performance.now() - t0))
    dbStatus = 'CONNECTED'
  } catch {
    dbStatus = 'DISCONNECTED'
    dbLatencyMs = null
  }

  const healthy = dbStatus === 'CONNECTED'
  const measuredAt = new Date().toISOString()
  setResponseStatus(event, healthy ? 200 : 503)

  return {
    status: healthy ? 'HEALTHY' : 'DEGRADED',
    service: 'DevKernelPulse-API-Gateway',
    version: 'v2.8.0-PURE-SQL-NEXT',
    region: 'europe-west4',
    database: dbStatus,
    dbLatencyMs,
    measuredAt,
    timestamp: measuredAt
  }
})