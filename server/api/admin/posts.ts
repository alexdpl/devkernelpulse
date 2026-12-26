// server/api/admin/posts.ts
import { timingSafeEqual } from 'node:crypto'
import { defineEventHandler, getQuery, createError, getHeader } from 'h3'
import { isServerSuperAdmin } from '~~/server/utils/rbac'
import { getDb } from '~~/server/utils/db' // <-- Import con alias di radice Nuxt 4
import { posts } from '~~/server/db/schema' // <-- Import con alias di radice Nuxt 4
import { desc, sql } from 'drizzle-orm'

export default defineEventHandler(async (event) => {
  try {
    // 1. Controllo di sicurezza centralizzato (sessione admin/superadmin o ADMIN_SECRET >= 32 constant-time)
    const adminSessionUser = event.context.adminUser || event.context.user
    const hasAdminSession = Boolean(adminSessionUser && isServerSuperAdmin(adminSessionUser))

    if (!hasAdminSession) {
      const config = useRuntimeConfig(event)
      const expectedSecret = String(
        config.adminSecret ||
        process.env.NUXT_ADMIN_SECRET ||
        process.env.ADMIN_SECRET ||
        ''
      ).trim()

      const authHeader = String(getHeader(event, 'authorization') || '').trim()
      const xAdminSecret = String(getHeader(event, 'x-admin-secret') || '').trim()
      const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i)
      const token = xAdminSecret || (bearerMatch?.[1] || '').trim()

      const bufA = token ? Buffer.from(token, 'utf8') : null
      const bufB = expectedSecret.length >= 32 ? Buffer.from(expectedSecret, 'utf8') : null
      const validSecret = Boolean(
        bufA &&
        bufB &&
        bufA.length === bufB.length &&
        timingSafeEqual(bufA, bufB)
      )

      if (!validSecret) {
        throw createError({
          statusCode: 401,
          statusMessage: 'Accesso negato. Chiave amministrativa non valida o mancante.',
        })
      }
    }

    // 2. Estrazione e normalizzazione parametri di paginazione O(N)
    const query = getQuery(event)
    const page = Math.max(1, parseInt(query.page as string, 10) || 1)
    const limit = Math.max(1, Math.min(100, parseInt(query.limit as string, 10) || 30))
    const offset = (page - 1) * limit

    const db = getDb()

    // 3. Esecuzione parallela indicizzata su Neon Database
    const [dataResult, countResult] = await Promise.all([
      db
        .select()
        .from(posts)
        .orderBy(desc(posts.createdAt))
        .limit(limit)
        .offset(offset),

      db
        .select({ count: sql<number>`count(*)` })
        .from(posts)
    ])

    // Conversione sicura in numero per evitare mismatch di tipo da Postgres
    const totalPosts = Number(countResult?.[0]?.count || 0)
    const totalPages = Math.ceil(totalPosts / limit) || 1
    const hasMore = offset + dataResult.length < totalPosts

    // 4. Risposta unificata e speculare al frontend
    return {
      success: true,
      data: dataResult,
      pagination: {
        page,
        limit,
        total: totalPosts,
        totalPages,
        hasMore
      }
    }

  } catch (error: any) {
    console.error('=== [ADMIN API ERROR] FALLIMENTO PAGINAZIONE MANUTENZIONE ===', error)

    // Preserva gli errori 401/400 già gestiti
    if (error.statusCode) {
      throw error
    }

    // Format unico per gli errori di connessione DB Neon
    throw createError({
      statusCode: 500,
      statusMessage: 'Errore DB Neon: impossibile recuperare i dati di manutenzione.',
    })
  }
})