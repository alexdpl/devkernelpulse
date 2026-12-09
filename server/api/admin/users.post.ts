// server/api/admin/users.post.ts
import { defineEventHandler, readBody, createError, setResponseHeader } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { ALL_VALID_ROLES, isServerSuperAdmin } from '~~/server/utils/rbac'

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'X-DKP-Version', 'v2.7.0-PURE-SQL-NEXT')

  const currentAdmin = event.context.adminUser
  if (!isServerSuperAdmin(currentAdmin)) {
    throw createError({ statusCode: 403, statusMessage: 'Solo SUPERADMIN / ADMIN possono modificare ruoli o sospendere account.' })
  }

  const body = (await readBody(event).catch(() => ({}))) || {}
  const action = String(body.action || 'set_role').trim()
  const targetId = Number(body.id || body.userId)

  if (!targetId || Number.isNaN(targetId)) {
    throw createError({ statusCode: 400, statusMessage: 'ID utente non valido.' })
  }

  const db = await getDb()
  if (!db) {
    throw createError({ statusCode: 500, statusMessage: 'Database Neon non disponibile.' })
  }

  if (action === 'toggle_ban') {
    if (Number(currentAdmin?.id) === targetId) {
      throw createError({ statusCode: 400, statusMessage: 'Non puoi sospendere il tuo stesso account amministrativo.' })
    }

    const res = await db.execute(sql`
      UPDATE users
      SET is_banned = NOT COALESCE(is_banned, FALSE)
      WHERE id = ${targetId}
      RETURNING id, username, email, role, COALESCE(is_banned, FALSE) AS "isBanned";
    `)
    const updated = extractRows(res)[0]
    if (!updated) throw createError({ statusCode: 404, statusMessage: 'Utente non trovato.' })

    return {
      success: true,
      ok: true,
      message: updated.isBanned
        ? `Account @${updated.username} sospeso con successo.`
        : `Account @${updated.username} riabilitato con successo.`,
      user: updated
    }
  }

  const rawRole = String(body.role || '').trim().toLowerCase()
  if (!rawRole || !ALL_VALID_ROLES.has(rawRole)) {
    throw createError({ statusCode: 400, statusMessage: `Ruolo RBAC non valido: ${body.role}` })
  }

  if (Number(currentAdmin?.id) === targetId && rawRole !== 'superadmin' && rawRole !== 'admin') {
    throw createError({ statusCode: 400, statusMessage: 'Non puoi declassare il tuo stesso account amministrativo attivo.' })
  }

  const storedRole = rawRole.toUpperCase()
  const rowsRes = await db.execute(sql`
    UPDATE users
    SET role = ${storedRole}
    WHERE id = ${targetId}
    RETURNING id, email, username, role;
  `)

  const updatedUser = extractRows(rowsRes)[0]
  if (!updatedUser) {
    throw createError({ statusCode: 404, statusMessage: 'Utente non trovato.' })
  }

  return {
    success: true,
    ok: true,
    version: 'v2.7.0-PURE-SQL-NEXT',
    message: `Ruolo RBAC di @${updatedUser.username} aggiornato a ${storedRole}.`,
    user: updatedUser
  }
})
