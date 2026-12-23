// server/api/jobs/index.get.ts
import { defineEventHandler, getQuery, setResponseHeader, setResponseStatus } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store, no-cache, must-revalidate')
  const query = getQuery(event)
  const page = Math.max(1, parseInt(query.page as string, 10) || 1)
  const limit = Math.min(50, Math.max(1, parseInt(query.limit as string, 10) || 15))
  const offset = (page - 1) * limit

  try {
    const db = getDb()
    if (!db) throw new Error('Database non disponibile')

    const dbRes = await db.execute(sql`
      SELECT id, title, company, location, type, apply_url, created_at
      FROM jobs
      ORDER BY created_at DESC, id DESC
      LIMIT ${limit + 1} OFFSET ${offset};
    `)
    const rows = extractRows(dbRes)
    const hasMore = rows.length > limit
    const items = hasMore ? rows.slice(0, limit) : rows

    const formattedJobs = items.map((j: any) => ({
      id: j.id,
      title: j.title,
      company: j.company || null,
      location: j.location || null,
      type: j.type || null,
      salary: null,
      tags: ['Italia Tech', ...(j.type ? [String(j.type)] : [])],
      url: j.apply_url || null,
      createdAt: j.created_at || null
    }))

    return {
      success: true,
      data: formattedJobs,
      pagination: { page, limit, hasMore }
    }
  } catch (err: any) {
    console.error('[JOBS API ERROR]:', err?.message || err)
    setResponseStatus(event, 503)
    return {
      success: false,
      error: err?.message || 'Errore lettura offerte tech dal database',
      data: [],
      pagination: { page, limit, hasMore: false }
    }
  }
})
