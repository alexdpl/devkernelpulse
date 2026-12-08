import { defineEventHandler, readBody, createError, setResponseHeader } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'X-DKP-Version', 'v2.7.0-PURE-SQL-NEXT')

  const body = await readBody(event)
  const db = await getDb()
  if (!db) throw createError({ statusCode: 500, statusMessage: 'Database non disponibile' })

  const siteTitle = String(body?.siteTitle || 'DevKernelPulse — The Next-Gen Developer & AI Ecosystem').trim()
  const metaDescription = String(body?.metaDescription || '').trim()
  const ogImage = String(body?.ogImage || 'https://devkernelpulse.org/og-cover.png').trim()
  const robotsPolicy = String(body?.robotsPolicy || 'index, follow').trim()
  const canonicalBase = String(body?.canonicalBase || 'https://devkernelpulse.org').trim().replace(/\/+$/, '')

  await db.execute(sql`
    INSERT INTO dkp_seo_settings (
      id, site_title, meta_description, og_image, robots_policy, canonical_base, updated_at
    )
    VALUES (
      1, ${siteTitle}, ${metaDescription}, ${ogImage}, ${robotsPolicy}, ${canonicalBase}, NOW()
    )
    ON CONFLICT (id) DO UPDATE SET
      site_title = EXCLUDED.site_title,
      meta_description = EXCLUDED.meta_description,
      og_image = EXCLUDED.og_image,
      robots_policy = EXCLUDED.robots_policy,
      canonical_base = EXCLUDED.canonical_base,
      updated_at = NOW();
  `)

  return {
    success: true,
    version: 'v2.7.0-PURE-SQL-NEXT',
    message: 'Configurazione SEO & Meta Tags salvata su Neon Pure SQL!'
  }
})