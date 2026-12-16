import { defineEventHandler, readBody, getRequestHeader, createError } from 'h3'
import { MailService } from '~~/server/services/mail.service'
import { requireMailAdmin } from '~~/server/utils/mail-auth'

export default defineEventHandler(async (event) => {
  const secret = String(
    process.env.DKP_MAIL_WEBHOOK_SECRET ||
    process.env.DKP_ADMIN_MASTER_KEY ||
    ''
  ).trim()

  const headerSecret = (
    getRequestHeader(event, 'x-dkp-mail-secret') ||
    getRequestHeader(event, 'x-api-key') ||
    ''
  ).trim()

  if (!secret || headerSecret !== secret) {
    requireMailAdmin(event)
  }

  const body = await readBody(event)
  const sender = String(body?.sender || body?.from || '').trim()
  const recipient = String(body?.recipient || body?.to || 'alex@devkernelpulse.org').trim()
  const subject = String(body?.subject || '(Nessun oggetto)').trim()
  const rawHtml = String(body?.html || body?.body_html || body?.text || body?.body_text || '')
  const rawText = String(body?.text || body?.body_text || '')

  if (!sender) {
    throw createError({ statusCode: 400, statusMessage: 'Mittente mancante' })
  }

  return await MailService.processInbound(sender, recipient, subject, rawHtml, rawText)
})
