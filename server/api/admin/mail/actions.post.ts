import { defineEventHandler, readBody, createError } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { MailService } from '~~/server/services/mail.service'
import { requireMailAdmin } from '~~/server/utils/mail-auth'
import type { MailFolder } from '~~/server/utils/sentinel-mail-guard'

const ALLOWED_FOLDERS = new Set<MailFolder>(['inbox', 'spam', 'sent', 'archive', 'trash'])

export default defineEventHandler(async (event) => {
  requireMailAdmin(event)
  const body = await readBody(event)
  const action = String(body?.action || '')

  if (action === 'move') {
    const ids = Array.isArray(body?.ids) ? body.ids.map(Number) : []
    const folder = String(body?.folder || '') as MailFolder
    if (!ALLOWED_FOLDERS.has(folder)) {
      throw createError({ statusCode: 400, statusMessage: 'Cartella non valida' })
    }
    return await MailService.moveMessages(ids, folder)
  }

  if (action === 'markRead') {
    const ids = Array.isArray(body?.ids) ? body.ids.map(Number) : []
    const isRead = body?.isRead !== false
    return await MailService.markRead(ids, isRead)
  }

  if (action === 'toggleStar') {
    const id = Number(body?.id || 0)
    const isStarred = Boolean(body?.isStarred)
    if (!id) throw createError({ statusCode: 400, statusMessage: 'ID mancante' })
    const db = await getDb()
    if (!db) throw createError({ statusCode: 503, statusMessage: 'DB offline' })
    await MailService.ensureSchema()
    await db.execute(sql`
      UPDATE pulse_mail_messages
      SET is_starred = ${isStarred}, updated_at = CURRENT_TIMESTAMP
      WHERE id = ${id};
    `)
    return { success: true, id, isStarred }
  }

  if (action === 'emptyFolder') {
    const folder = String(body?.folder || '')
    if (folder !== 'spam' && folder !== 'trash') {
      throw createError({ statusCode: 400, statusMessage: 'Puoi svuotare solo spam o trash' })
    }
    return await MailService.emptyFolder(folder)
  }

  throw createError({ statusCode: 400, statusMessage: 'Azione non supportata' })
})
