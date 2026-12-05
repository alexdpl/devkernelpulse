// server/api/admin/jobs/[id].delete.ts
import { defineEventHandler, getRouterParam, createError } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { verifyAdminOrCronAuth } from '~~/server/utils/cronAuth'

export default defineEventHandler(async (event) => {
  const db = await getDb()
  if (!db) throw createError({ statusCode: 500, statusMessage: 'Database Neon non disponibile.' })

  await verifyAdminOrCronAuth(event, db)

  const id = Number(getRouterParam(event, 'id') || 0)
  if (!id) throw createError({ statusCode: 400, statusMessage: 'ID del job non valido.' })

  const deleted: any = await db.execute(sql`
    DELETE FROM jobs WHERE id = ${id} RETURNING id;
  `)
  const rows = Array.isArray(deleted) ? deleted : (deleted?.rows || [])
  if (!rows.length) throw createError({ statusCode: 404, statusMessage: 'Annuncio di lavoro non trovato.' })

  return { success: true, message: 'Job eliminato con successo.' }
})
