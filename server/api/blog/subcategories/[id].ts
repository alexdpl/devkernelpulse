import { defineEventHandler, getRouterParam, readBody, createError } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '../../../utils/db'

export default defineEventHandler(async (event) => {
  const id = Number(getRouterParam(event, 'id'))
  if (!id || Number.isNaN(id)) {
    throw createError({ statusCode: 400, statusMessage: 'ID sottocategoria non valido.' })
  }

  const db = await getDb()
  if (!db) {
    throw createError({ statusCode: 500, statusMessage: 'Database non disponibile.' })
  }

  const method = event.method.toUpperCase()

  if (method === 'DELETE') {
    await db.execute(sql`UPDATE blog_posts SET subcategory_id = NULL WHERE subcategory_id = ${id};`).catch(() => null)
    await db.execute(sql`DELETE FROM blog_subcategories WHERE id = ${id};`)
    return { success: true, deletedId: id }
  }

  if (method === 'PUT' || method === 'PATCH') {
    const body = (await readBody(event).catch(() => ({}))) || {}
    const name = String(body.name || '').trim()
    const slug = String(body.slug || name)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
    const categoryId = body.categoryId ? Number(body.categoryId) : null

    if (!name) {
      throw createError({ statusCode: 400, statusMessage: 'Il nome della sottocategoria è obbligatorio.' })
    }

    if (categoryId) {
      await db.execute(sql`
        UPDATE blog_subcategories
        SET name = ${name}, slug = ${slug}, category_id = ${categoryId}
        WHERE id = ${id};
      `)
    } else {
      await db.execute(sql`
        UPDATE blog_subcategories
        SET name = ${name}, slug = ${slug}
        WHERE id = ${id};
      `)
    }

    return { success: true, data: { id, name, slug, categoryId } }
  }

  throw createError({ statusCode: 405, statusMessage: 'Metodo non consentito.' })
})