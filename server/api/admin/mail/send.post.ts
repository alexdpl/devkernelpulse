import { defineEventHandler, readBody, createError } from 'h3'
import { MailService } from '~~/server/services/mail.service'
import { requireMailAdmin } from '~~/server/utils/mail-auth'

export default defineEventHandler(async (event) => {
  requireMailAdmin(event)
  const body = await readBody(event)

  const from = String(body?.from || 'alex@devkernelpulse.org').trim()
  const to = String(body?.to || '').trim()
  const subject = String(body?.subject || '').trim()
  const html = String(body?.html || '').trim()
  const replyToId = body?.replyToId ? Number(body.replyToId) : undefined

  if (!to || !subject || !html) {
    throw createError({ statusCode: 400, statusMessage: 'Destinatario, oggetto e testo sono obbligatori' })
  }

  return await MailService.sendOutbound({ from, to, subject, html, replyToId })
})
