// server/api/admin/jobs/index.ts
import { defineEventHandler, readBody, createError, setResponseHeader } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { verifyAdminOrCronAuth } from '~~/server/utils/cronAuth'

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

function mapDbJobRow(r: any) {
  return {
    id: r.id,
    title: r.title || '',
    company: r.company || 'DKP Tech Partner',
    location: r.location || 'Full Remote (Italia)',
    type: r.type || 'remote',
    applyUrl: r.apply_url || r.applyUrl || 'https://devkernelpulse.org/jobs',
    tags: 'TypeScript, Cloud, Pure SQL',
    salary: 'Competitiva / RAL Verificata',
    isFeatured: false,
    isActive: true,
    createdAt: r.created_at || r.createdAt || new Date().toISOString()
  }
}

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store, no-cache, must-revalidate')
  const method = event.method
  const db = await getDb()
  if (!db) {
    throw createError({ statusCode: 500, statusMessage: 'Database Neon non disponibile.' })
  }

  await verifyAdminOrCronAuth(event, db)

  if (method === 'GET') {
    try {
      const res = await db.execute(sql`
        SELECT id, title, company, location, type, apply_url, user_id, created_at
        FROM jobs
        ORDER BY created_at DESC, id DESC
        LIMIT 200;
      `)
      const formatted = extractRows(res).map(mapDbJobRow)
      return {
        success: true,
        jobs: formatted,
        data: formatted
      }
    } catch (error: any) {
      console.error('Errore durante il recupero dei jobs:', error)
      throw createError({
        statusCode: 500,
        statusMessage: 'Errore durante la lettura degli annunci dal database.'
      })
    }
  }

  if (method === 'POST') {
    const body = await readBody(event).catch(() => ({}))
    const title = String(body?.title || '').trim()
    const company = String(body?.company || 'DevKernelPulse Partner').trim()
    const location = String(body?.location || 'Full Remote (Italia)').trim()
    const type = String(body?.type || 'remote').trim()
    const applyUrl = String(body?.applyUrl || body?.url || 'https://devkernelpulse.org/jobs').trim()

    if (!title) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Il titolo dell\'annuncio ? un campo obbligatorio.'
      })
    }

    try {
      const uRes = await db.execute(sql`
        SELECT id FROM users
        ORDER BY CASE WHEN LOWER(COALESCE(role, '')) = 'admin' THEN 0 ELSE 1 END, id ASC
        LIMIT 1;
      `)
      const ownerId = Number(extractRows(uRes)[0]?.id || 1)

      const inserted = await db.execute(sql`
        INSERT INTO jobs (title, company, location, type, apply_url, user_id, created_at)
        VALUES (${title}, ${company}, ${location}, ${type}, ${applyUrl}, ${ownerId}, NOW())
        RETURNING id, title, company, location, type, apply_url, created_at;
      `)
      const job = mapDbJobRow(extractRows(inserted)[0] || {})
      return {
        success: true,
        message: 'Annuncio di lavoro inserito con successo.',
        job,
        data: job
      }
    } catch (error: any) {
      console.error('Errore durante l\'inserimento del job:', error)
      throw createError({
        statusCode: 500,
        statusMessage: 'Errore durante il salvataggio dell\'annuncio nel database.'
      })
    }
  }

  throw createError({
    statusCode: 405,
    statusMessage: 'Metodo non supportato. Utilizzare GET o POST.'
  })
})
