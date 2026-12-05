// server/api/jobs/index.get.ts
import { defineEventHandler, getQuery, setResponseHeader } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { fetchItalianTechJobs, roundRobinInterleave, syncJobsToNeonJobsTable } from '~~/server/utils/dkpCrawlerService'

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store, no-cache, must-revalidate')
  try {
    const query = getQuery(event)
    const page = Math.max(1, parseInt(query.page as string, 10) || 1)
    const limit = Math.max(1, parseInt(query.limit as string, 10) || 15)
    const offset = (page - 1) * limit

    const db = await getDb()
    if (!db) throw new Error('Database non disponibile')

    let dbRes = await db.execute(sql`
      SELECT id, title, company, location, type, apply_url, created_at
      FROM jobs
      ORDER BY created_at DESC, id DESC
      LIMIT ${limit + 1} OFFSET ${offset};
    `)
    let rows = extractRows(dbRes)

    if (page === 1 && rows.length < 4) {
      const itJobs = await fetchItalianTechJobs()
      const interleaved = roundRobinInterleave([
        itJobs.itjobs,
        itJobs.linkedinIt,
        itJobs.datapizza,
        itJobs.techcompenso
      ])
      await syncJobsToNeonJobsTable(interleaved)

      dbRes = await db.execute(sql`
        SELECT id, title, company, location, type, apply_url, created_at
        FROM jobs
        ORDER BY created_at DESC, id DESC
        LIMIT ${limit + 1} OFFSET ${offset};
      `)
      rows = extractRows(dbRes)
    }

    const hasMore = rows.length > limit
    const items = hasMore ? rows.slice(0, limit) : rows

    const formattedJobs = items.map((j: any) => ({
      id: j.id,
      title: j.title,
      company: j.company || 'DKP Tech Partner',
      location: j.location || 'Full Remote (Italia)',
      type: j.type || 'remote',
      salary: 'Meritocratico / RAL Verificata',
      tags: ['Italia Tech', j.type || 'Remote'],
      url: j.apply_url || '#',
      createdAt: j.created_at || new Date().toISOString()
    }))

    return {
      success: true,
      data: formattedJobs,
      pagination: {
        page,
        limit,
        hasMore
      }
    }
  } catch (err) {
    console.warn('?? [JOBS API WARN] Errore lettura DB, uso fallback:', err)
    return {
      success: true,
      data: [
        {
          id: 1,
          title: '[ItJobs.it] Senior Nuxt 4 & TypeScript Architect (Full Remote Italia)',
          company: 'DevKernelPulse Partner Network',
          location: 'Full Remote (Italia)',
          salary: '?55.000 - ?75.000',
          tags: ['Nuxt 4', 'TypeScript', 'ItJobs.it'],
          url: 'https://www.itjobs.it/',
          createdAt: new Date().toISOString()
        }
      ],
      pagination: { page: 1, limit: 15, hasMore: false }
    }
  }
})
