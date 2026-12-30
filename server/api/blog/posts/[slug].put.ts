// server/api/blog/posts/[slug].put.ts
import { defineEventHandler, getRouterParam, readBody, createError } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '../../../utils/db'
import { BlockchainService } from '../../../utils/blockchainService'
import { extractDkpUserFromEvent } from '../../../utils/session'
import { isServerSuperAdmin, resolveNormalizedRole } from '../../../utils/rbac'
import { markStaleTranslationsIfHashChanged, scheduleEntityTranslation } from '../../../utils/translationHooks'

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

const ALLOWED_PUBLISHER_STATUS = new Set(['published', 'draft', 'pending_vault'])
const ALLOWED_USER_STATUS = new Set(['draft', 'pending_vault'])

export default defineEventHandler(async (event) => {
  const sessionUser = extractDkpUserFromEvent(event)
  const sessionUserId = Number(sessionUser?.id)
  if (!sessionUser || !Number.isSafeInteger(sessionUserId) || sessionUserId <= 0) {
    throw createError({ statusCode: 401, statusMessage: 'Autenticazione richiesta per modificare un articolo.' })
  }

  const rawParam = String(getRouterParam(event, 'slug') || '').trim()
  if (!rawParam) {
    throw createError({ statusCode: 400, statusMessage: 'ID o slug articolo mancante.' })
  }

  const body = (await readBody(event).catch(() => ({}))) || {}
  const db = await getDb()
  if (!db) {
    throw createError({ statusCode: 500, statusMessage: 'Database non disponibile.' })
  }

  const dbUser = extractRows(
    await db.execute(sql`SELECT id, username, role FROM users WHERE id = ${sessionUserId} LIMIT 1;`)
  )[0]
  if (!dbUser?.id) {
    throw createError({ statusCode: 401, statusMessage: 'Sessione non valida o utente inesistente.' })
  }

  const isAdmin = isServerSuperAdmin({ role: dbUser.role, username: dbUser.username })
  const normalizedRole = resolveNormalizedRole(dbUser.role, dbUser.username)

  const isNumericId = /^\d+$/.test(rawParam)
  const whereClause = isNumericId
    ? sql`(id = ${Number(rawParam)} OR slug = ${rawParam})`
    : sql`slug = ${rawParam}`

  const existing = extractRows(
    await db.execute(sql`SELECT * FROM blog_posts WHERE ${whereClause} LIMIT 1;`)
  )[0]

  if (!existing) {
    throw createError({ statusCode: 404, statusMessage: 'Articolo non trovato nel database.' })
  }

  if (!isAdmin && Number(existing.author_id) !== Number(dbUser.id)) {
    throw createError({ statusCode: 403, statusMessage: 'Non hai il permesso di modificare questo articolo.' })
  }

  const postId = Number(existing.id)
  const nextTitle = body.title !== undefined ? String(body.title).trim() : String(existing.title || '')
  if (!nextTitle || nextTitle.length > 255) {
    throw createError({ statusCode: 400, statusMessage: 'Titolo non valido (1-255 caratteri).' })
  }

  const nextContent = body.content !== undefined ? String(body.content) : String(existing.content || '')
  const nextExcerpt = (body.excerpt ?? body.summary) !== undefined ? (body.excerpt ?? body.summary) : existing.excerpt

  let nextStatus = String(existing.status || 'pending_vault')
  if (body.status !== undefined) {
    const requested = String(body.status).trim().toLowerCase()
    if (isAdmin && requested && requested.length <= 20) {
      nextStatus = requested
    } else if (normalizedRole === 'publisher' && ALLOWED_PUBLISHER_STATUS.has(requested)) {
      nextStatus = requested
    } else if (ALLOWED_USER_STATUS.has(requested)) {
      nextStatus = requested
    }
  }

  const updated = extractRows(
    await db.execute(sql`
      UPDATE blog_posts
      SET
        title = ${nextTitle},
        content = ${nextContent},
        excerpt = ${nextExcerpt},
        status = ${nextStatus},
        updated_at = NOW()
      WHERE id = ${postId}
      RETURNING *;
    `)
  )[0]

  const proof = await BlockchainService.notarizeEntity(db, {
    entityType: 'blog',
    entityId: postId,
    title: nextTitle,
    content: nextContent
  }).catch(() => null)

  const cleanExcerpt = String(nextExcerpt || '').trim()
  await markStaleTranslationsIfHashChanged(db, {
    entityType: 'blog_post',
    entityId: postId,
    title: nextTitle,
    excerpt: cleanExcerpt,
    content: nextContent
  }).catch(() => 0)

  if (nextStatus.trim().toUpperCase() === 'PUBLISHED' && updated?.slug) {
    scheduleEntityTranslation(event, db, {
      entityType: 'blog_post',
      entityId: postId,
      slug: String(updated.slug).trim(),
      title: nextTitle,
      excerpt: cleanExcerpt,
      content: nextContent
    })
  }

  return {
    success: true,
    message: 'Articolo aggiornato con successo!',
    data: {
      ...updated,
      vaultHash: proof?.vaultHash || updated.vault_hash,
      vaultBlockNumber: proof?.blockNumber ?? updated.vault_block_number
    }
  }
})