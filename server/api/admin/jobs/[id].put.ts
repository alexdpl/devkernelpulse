// server/api/admin/jobs/[id].put.ts
import { defineEventHandler, getRouterParam, readBody, createError } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { verifyAdminOrCronAuth } from '~~/server/utils/cronAuth'

export default defineEventHandler(async (event) => {
  const db = await getDb()
  if (!db) throw createError({ statusCode: 500, statusMessage: 'Database Neon non disponibile.' })

  await verifyAdminOrCronAuth(event, db)

  const id = Number(getRouterParam(event, 'id') || 0)
  if (!id) throw createError({ statusCode: 400, statusMessage: 'ID del job non valido.' })

  const body = await readBody(event).catch(() => ({}))
  const title = String(body?.title || '').trim()
  const company = String(body?.company || 'DKP Tech Partner').trim()
  const location = String(body?.location || 'Full Remote (Italia)').trim()
  const type = String(body?.type || 'remote').trim()
  const applyUrl = String(body?.applyUrl || body?.url || '').trim()

  if (!title) throw createError({ statusCode: 400, statusMessage: 'Titolo obbligatorio.' })

  const updated: any = await db.execute(sql`
    UPDATE jobs
    SET title = ${title},
        company = ${company},
        location = ${location},
        type = ${type},
        apply_url = ${applyUrl}
    WHERE id = ${id}
    RETURNING id, title, company, location, type, apply_url AS "applyUrl", created_at AS "createdAt";
  `)
  const rows = Array.isArray(updated) ? updated : (updated?.rows || [])
  if (!rows.length) throw createError({ statusCode: 404, statusMessage: 'Job non trovato.' })

  return { success: true, job: rows[0] }
})
