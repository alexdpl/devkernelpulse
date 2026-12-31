// server/api/publisher/blog/posts.post.ts
import crypto from 'node:crypto'
import { defineEventHandler, readBody, createError } from 'h3'
import { sql } from 'drizzle-orm'
import {
  consumePublisherQuotaAtomic,
  extractSqlRows,
  logPublisherAction,
  normalizeTagsList,
  refundPublisherQuota,
  requirePublisherAuth,
  slugifyText
} from '~~/server/utils/publisherAuth'
import { BlockchainService } from '~~/server/utils/blockchainService'
import { submitUrlsToIndexNow } from '~~/server/utils/indexnow'
import { scheduleEntityTranslation } from '~~/server/utils/translationHooks'

const ALLOWED_STATUS = new Set(['published', 'draft', 'pending_vault'])

export default defineEventHandler(async (event) => {
  const { db, ctx } = await requirePublisherAuth(event, 'blog:write')

  const body = (await readBody(event).catch(() => ({}))) || {}
  const cleanTitle = String(body.title || '').trim()
  const cleanContent = String(body.content || '').trim()
  const cleanExcerpt = body.excerpt ?? body.summary ? String(body.excerpt ?? body.summary).trim().slice(0, 600) : null
  const cleanSubtitle = body.subtitle ? String(body.subtitle).trim().slice(0, 300) : null
  const cleanStack = body.stack ? String(body.stack).trim().slice(0, 200) : null
  const cleanTags = normalizeTagsList(body.tags, 12)

  if (cleanTitle.length < 3 || cleanTitle.length > 255) {
    throw createError({ statusCode: 400, statusMessage: 'Il titolo deve avere tra 3 e 255 caratteri.' })
  }
  if (cleanContent.length < 20 || cleanContent.length > 100000) {
    throw createError({ statusCode: 400, statusMessage: 'Il contenuto deve avere tra 20 e 100.000 caratteri.' })
  }

  const reqStatus = String(body.status || 'published').trim().toLowerCase()
  const finalStatus = ALLOWED_STATUS.has(reqStatus) ? reqStatus : 'published'

  await BlockchainService.ensureSchema(db).catch(() => null)
  await db.execute(sql`
    ALTER TABLE blog_posts
      ADD COLUMN IF NOT EXISTS subtitle TEXT,
      ADD COLUMN IF NOT EXISTS stack TEXT,
      ADD COLUMN IF NOT EXISTS vault_block_number INTEGER,
      ADD COLUMN IF NOT EXISTS vault_hash VARCHAR(128),
      ADD COLUMN IF NOT EXISTS vault_certificate_id VARCHAR(128),
      ADD COLUMN IF NOT EXISTS is_verified BOOLEAN DEFAULT false;
  `).catch(() => null)

  // Rileva il tipo reale della colonna tags (text[] vs jsonb vs text)
  const colInfo = extractSqlRows(
    await db.execute(sql`
      SELECT data_type, udt_name
      FROM information_schema.columns
      WHERE table_name = 'blog_posts' AND column_name = 'tags'
      LIMIT 1;
    `)
  )[0]
  const tagsDataType = String(colInfo?.data_type || '').toUpperCase()
  const tagsUdtName = String(colInfo?.udt_name || '').toLowerCase()
  const isPgArray = tagsDataType === 'ARRAY' || tagsUdtName.startsWith('_')
  const isJsonb = tagsDataType === 'JSONB' || tagsDataType === 'JSON'

  // Publisher usa solo categorie esistenti (non crea categorie arbitrarie)
  let finalCategoryId: number | null = null
  if (body.categoryId && Number.isSafeInteger(Number(body.categoryId)) && Number(body.categoryId) > 0) {
    const found = extractSqlRows(
      await db.execute(sql`SELECT id FROM blog_categories WHERE id = ${Number(body.categoryId)} LIMIT 1;`)
    )[0]
    if (!found?.id) {
      throw createError({ statusCode: 400, statusMessage: 'categoryId inesistente. Usa GET /api/publisher/targets.' })
    }
    finalCategoryId = Number(found.id)
  } else if (body.category) {
    const catName = String(body.category).trim()
    const catSlug = slugifyText(catName)
    const found = extractSqlRows(
      await db.execute(sql`
        SELECT id FROM blog_categories
        WHERE name ILIKE ${catName} OR slug ILIKE ${catSlug}
        LIMIT 1;
      `)
    )[0]
    if (found?.id) finalCategoryId = Number(found.id)
  }
  if (!finalCategoryId) {
    const fallbackCat = extractSqlRows(
      await db.execute(sql`SELECT id FROM blog_categories ORDER BY id ASC LIMIT 1;`)
    )[0]
    finalCategoryId = fallbackCat?.id ? Number(fallbackCat.id) : null
  }

  let finalSubcategoryId: number | null = null
  if (body.subcategoryId && Number.isSafeInteger(Number(body.subcategoryId)) && Number(body.subcategoryId) > 0) {
    const foundSub = extractSqlRows(
      await db.execute(sql`SELECT id FROM blog_subcategories WHERE id = ${Number(body.subcategoryId)} LIMIT 1;`)
    )[0]
    if (foundSub?.id) finalSubcategoryId = Number(foundSub.id)
  }

  // Idempotenza su slug o titolo per lo stesso autore publisher
  const requestedSlug = body.slug ? slugifyText(String(body.slug)) : ''
  let generatedSlug = (requestedSlug || slugifyText(cleanTitle) || `post-${Date.now()}`).slice(0, 240)

  const duplicatePost = extractSqlRows(
    await db.execute(sql`
      SELECT * FROM blog_posts
      WHERE author_id = ${ctx.userId}
        AND (slug = ${generatedSlug} OR LOWER(TRIM(title)) = LOWER(${cleanTitle}))
      ORDER BY id ASC
      LIMIT 1;
    `)
  )[0]

  if (duplicatePost?.id) {
    const url = `https://devkernelpulse.org/blog/${encodeURIComponent(String(duplicatePost.slug))}`
    return {
      success: true,
      idempotent: true,
      url,
      canonicalUrl: url,
      data: duplicatePost
    }
  }

  const existingSlug = extractSqlRows(
    await db.execute(sql`SELECT id FROM blog_posts WHERE slug = ${generatedSlug} LIMIT 1;`)
  )[0]
  if (existingSlug?.id) {
    generatedSlug = `${generatedSlug.slice(0, 232)}-${Date.now().toString(36).slice(-5)}`
  }

  const certSuffix = (
    crypto.randomBytes(8).toString('base64url').replace(/[^a-zA-Z0-9]/g, '').toUpperCase() + 'AAAAAA'
  ).slice(0, 6)
  const vaultCertificateId = `DKP-VAULT-CERT-PUB-${certSuffix}`

  const tagsSqlExpr = isPgArray
    ? sql`${`{${cleanTags.map((t) => `"${t.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`).join(',')}}`}::text[]`
    : isJsonb
      ? sql`${JSON.stringify(cleanTags)}::jsonb`
      : sql`${JSON.stringify(cleanTags)}`

  await consumePublisherQuotaAtomic(db, ctx)

  let newPost: any
  try {
    newPost = extractSqlRows(
      await db.execute(sql`
        INSERT INTO blog_posts (
          title, subtitle, slug, content, excerpt, stack,
          category_id, subcategory_id, author_id,
          tags, status, is_verified, vault_certificate_id, views, likes
        ) VALUES (
          ${cleanTitle}, ${cleanSubtitle}, ${generatedSlug}, ${cleanContent}, ${cleanExcerpt}, ${cleanStack},
          ${finalCategoryId}, ${finalSubcategoryId}, ${ctx.userId},
          ${tagsSqlExpr}, ${finalStatus}, false, ${vaultCertificateId}, 0, 0
        )
        RETURNING *;
      `)
    )[0]
  } catch (err) {
    await refundPublisherQuota(db, ctx)
    throw err
  }

  const postId = Number(newPost.id)
  const proof = await BlockchainService.notarizeEntity(db, {
    entityType: 'blog',
    entityId: postId,
    title: cleanTitle,
    content: cleanContent
  }).catch(() => null)

  await logPublisherAction(db, ctx, 'blog_post', 'blog_posts', postId).catch((err) => {
    console.warn('[publisher/blog/posts] audit log failed after insert:', err?.message || err)
  })

  const relativePath = `/blog/${encodeURIComponent(generatedSlug)}`
  if (finalStatus === 'published') {
    submitUrlsToIndexNow([relativePath, '/blog']).catch(() => null)
    scheduleEntityTranslation(event, db, {
      entityType: 'blog_post',
      entityId: postId,
      slug: String(newPost.slug || generatedSlug).trim(),
      title: cleanTitle,
      excerpt: String(cleanExcerpt || '').trim(),
      content: cleanContent
    })
  }

  const fullUrl = `https://devkernelpulse.org${relativePath}`
  return {
    success: true,
    url: fullUrl,
    canonicalUrl: fullUrl,
    status: finalStatus,
    data: {
      ...newPost,
      vaultHash: proof?.vaultHash || newPost.vault_hash || null,
      vaultBlockNumber: proof?.blockNumber ?? newPost.vault_block_number ?? null
    }
  }
})