// server/api/translator/content.get.ts
import { defineEventHandler, getQuery, createError } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '../../utils/db'
import {
  DKP_PRIMARY_LOCALE,
  normalizeLocale,
  getVerifiedTranslationBySlug,
  getVerifiedTranslationByEntityId,
  listVerifiedLocalesForEntity
} from '../../utils/contentTranslations'

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const rawType = String(query.type || '').trim()
  const entityType = rawType === 'node_thread' ? 'node_thread' : (rawType === 'blog_post' ? 'blog_post' : '')
  const locale = normalizeLocale(query.lang)

  if (!entityType) {
    throw createError({ statusCode: 400, statusMessage: 'Parametro type non valido (blog_post | node_thread)' })
  }
  if (!locale || locale === DKP_PRIMARY_LOCALE) {
    throw createError({ statusCode: 400, statusMessage: 'Parametro lang deve essere una lingua secondaria supportata' })
  }

  const db = await getDb()
  if (!db) {
    return { ok: true, found: false, locale, entityType, verifiedLocales: [] as string[], source: null, translation: null }
  }

  if (entityType === 'blog_post') {
    const slug = String(query.slug || '').trim()
    if (!slug) {
      throw createError({ statusCode: 400, statusMessage: 'Parametro slug mancante' })
    }

    const postRows = extractRows(await db.execute(sql`
      SELECT
        id,
        slug,
        title,
        COALESCE(NULLIF(TRIM(excerpt), ''), NULLIF(TRIM(subtitle), ''), '') AS excerpt,
        COALESCE(NULLIF(TRIM(stack), ''), 'Engineering') AS category,
        vault_hash AS "vaultHash",
        created_at AS "createdAt",
        updated_at AS "updatedAt"
      FROM blog_posts
      WHERE slug = ${slug}
        AND UPPER(COALESCE(status, 'PUBLISHED')) = 'PUBLISHED'
      LIMIT 1
    `).catch(() => []))

    const post = postRows[0]
    if (!post) {
      return { ok: true, found: false, notFoundSource: true, locale, entityType, verifiedLocales: [] as string[], source: null, translation: null }
    }

    const verifiedLocales = (await listVerifiedLocalesForEntity(db, 'blog_post', post.id))
      .filter((l) => l !== DKP_PRIMARY_LOCALE)

    const translation = await getVerifiedTranslationByEntityId(db, 'blog_post', post.id, locale)
      || await getVerifiedTranslationBySlug(db, 'blog_post', slug, locale)

    if (!translation || translation.entityId !== String(post.id)) {
      return {
        ok: true,
        found: false,
        notFoundSource: false,
        locale,
        entityType,
        verifiedLocales,
        source: {
          id: post.id,
          slug: post.slug,
          title: post.title,
          category: post.category
        },
        translation: null
      }
    }

    return {
      ok: true,
      found: true,
      locale,
      entityType,
      verifiedLocales,
      source: {
        id: post.id,
        slug: post.slug,
        title: post.title,
        excerpt: post.excerpt,
        category: post.category,
        vaultHash: post.vaultHash || null,
        createdAt: post.createdAt || null,
        updatedAt: post.updatedAt || post.createdAt || null
      },
      translation: {
        title: translation.title,
        excerpt: translation.excerpt,
        content: translation.content,
        provider: translation.provider,
        sourceLocale: translation.sourceLocale,
        updatedAt: translation.updatedAt
      }
    }
  }

  // node_thread
  const rawId = String(query.id || '').trim()
  const m = rawId.match(/^(\d+)/)
  if (!m) {
    return { ok: true, found: false, notFoundSource: true, locale, entityType, verifiedLocales: [] as string[], source: null, translation: null }
  }
  const numericId = Number(m[1])

  const threadRows = extractRows(await db.execute(sql`
    SELECT
      np.id,
      np.title,
      np.vault_hash AS "vaultHash",
      np.created_at AS "createdAt",
      np.updated_at AS "updatedAt",
      COALESCE(NULLIF(TRIM(n.name), ''), 'DKP Talks') AS "nodeName",
      COALESCE(NULLIF(TRIM(n.slug), ''), 'general') AS "nodeSlug"
    FROM node_posts np
    LEFT JOIN nodes n ON n.id = np.node_id
    WHERE np.id = ${numericId}
      AND COALESCE(n.is_private, false) = false
    LIMIT 1
  `).catch(() => []))

  const thread = threadRows[0]
  if (!thread) {
    return { ok: true, found: false, notFoundSource: true, locale, entityType, verifiedLocales: [] as string[], source: null, translation: null }
  }

  const verifiedLocales = (await listVerifiedLocalesForEntity(db, 'node_thread', thread.id))
    .filter((l) => l !== DKP_PRIMARY_LOCALE)

  const translation = await getVerifiedTranslationByEntityId(db, 'node_thread', thread.id, locale)
  if (!translation) {
    return {
      ok: true,
      found: false,
      notFoundSource: false,
      locale,
      entityType,
      verifiedLocales,
      source: {
        id: thread.id,
        title: thread.title,
        nodeName: thread.nodeName,
        nodeSlug: thread.nodeSlug
      },
      translation: null
    }
  }

  return {
    ok: true,
    found: true,
    locale,
    entityType,
    verifiedLocales,
    source: {
      id: thread.id,
      title: thread.title,
      nodeName: thread.nodeName,
      nodeSlug: thread.nodeSlug,
      vaultHash: thread.vaultHash || null,
      createdAt: thread.createdAt || null,
      updatedAt: thread.updatedAt || thread.createdAt || null
    },
    translation: {
      title: translation.title,
      excerpt: translation.excerpt,
      content: translation.content,
      provider: translation.provider,
      sourceLocale: translation.sourceLocale,
      updatedAt: translation.updatedAt
    }
  }
})