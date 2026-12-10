import { defineEventHandler, setResponseHeader } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store, no-cache, must-revalidate')
  const db = await Promise.resolve(getDb())
  if (!db) return { success: true, data: [] }

  try {
    const catRes = await db.execute(sql`
      SELECT id, name, slug, COALESCE(description, '') AS description
      FROM blog_categories
      ORDER BY id ASC;
    `)
    const subRes = await db.execute(sql`
      SELECT id, category_id, TRIM(name) AS name, slug
      FROM blog_subcategories
      ORDER BY id ASC;
    `)

    const cats = extractRows(catRes)
    const subs = extractRows(subRes)

    const data = cats.map((c: any) => {
      const cid = Number(c.id)
      const catSubs = subs
        .filter((s: any) => Number(s.category_id) === cid)
        .map((s: any) => ({
          id: Number(s.id),
          name: String(s.name).trim(),
          slug: String(s.slug)
        }))
      return {
        id: cid,
        name: String(c.name).trim(),
        slug: String(c.slug),
        description: String(c.description || ''),
        subcategories: catSubs
      }
    })

    return { success: true, data }
  } catch (error: any) {
    console.error('[api/blog/categories] Errore:', error)
    return { success: false, data: [], error: error?.message || 'Errore recupero categorie' }
  }
})
