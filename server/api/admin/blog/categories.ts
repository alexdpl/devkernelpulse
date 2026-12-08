import { defineEventHandler, readBody, createError, setResponseHeader } from 'h3'
import { sql } from 'drizzle-orm'
import { queryRows } from '~~/server/utils/pureSql'

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'X-DKP-Version', 'v2.7.0-PURE-SQL-NEXT')
  const method = event.method

  if (method === 'GET') {
    const categories = await queryRows(sql`
      SELECT id, name, slug, description, created_at
      FROM dkp_blog_categories
      ORDER BY name ASC
    `)
    return { ok: true, version: 'v2.7.0-PURE-SQL-NEXT', categories }
  }

  if (method === 'POST') {
    const body = await readBody<{ name?: string; slug?: string; description?: string }>(event)
    const name = body?.name?.trim()
    if (!name) throw createError({ statusCode: 400, statusMessage: 'Category name required' })

    const slug = (body?.slug?.trim() || name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')

    const rows = await queryRows(sql`
      INSERT INTO dkp_blog_categories (name, slug, description)
      VALUES (${name}, ${slug}, ${body?.description ?? ''})
      ON CONFLICT (slug) DO UPDATE
      SET name = EXCLUDED.name, description = EXCLUDED.description
      RETURNING id, name, slug, description
    `)
    return { ok: true, version: 'v2.7.0-PURE-SQL-NEXT', category: rows[0] }
  }

  if (method === 'DELETE') {
    const { id } = await readBody<{ id?: string | number }>(event)
    if (!id) throw createError({ statusCode: 400, statusMessage: 'Category id required' })

    await queryRows(sql`DELETE FROM dkp_blog_categories WHERE id = ${id}`)
    return { ok: true, version: 'v2.7.0-PURE-SQL-NEXT', deletedId: id }
  }

  throw createError({ statusCode: 405, statusMessage: 'Method Not Allowed' })
})