// server/api/contact.post.ts
import { defineEventHandler, readBody, createError } from 'h3'
import { getTrustedClientIp } from '~~/server/utils/clientIp'
import { sql } from 'drizzle-orm'
import { createHash } from 'node:crypto'
import { getDb } from '~~/server/utils/db'
import { sendSentinelEmailDetailed } from '~~/server/utils/mailer'

function sanitizePlainText(raw: unknown, maxLen: number): string {
  return String(raw || '')
    .replace(/[<>]/g, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen)
}

export default defineEventHandler(async (event) => {
  const body = await readBody(event)

  if (body?.websiteHoneypot) {
    return { success: true, message: 'Messaggio ricevuto.' }
  }

  const name = sanitizePlainText(body?.name, 120)
  const email = sanitizePlainText(body?.email, 180).toLowerCase()
  const subject = sanitizePlainText(body?.subject || 'Informazioni sulla Community', 160)
  const message = sanitizePlainText(body?.message, 4000)
  const gdprConsent = Boolean(body?.gdprConsent)
  let gdprAcceptedAt: string | null = null
  if (body?.gdprAcceptedAt) {
    const parsedGdpr = new Date(body.gdprAcceptedAt)
    if (Number.isNaN(parsedGdpr.getTime())) {
      throw createError({ statusCode: 400, statusMessage: 'Timestamp consenso GDPR non valido.' })
    }
    gdprAcceptedAt = parsedGdpr.toISOString()
  }

  if (!name || name.length < 2) {
    throw createError({ statusCode: 400, statusMessage: 'Inserisci un nome valido di almeno 2 caratteri.' })
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw createError({ statusCode: 400, statusMessage: 'Inserisci un indirizzo email valido.' })
  }
  if (!message || message.length < 10) {
    throw createError({ statusCode: 400, statusMessage: 'Il messaggio deve contenere almeno 10 caratteri.' })
  }
  if (!gdprConsent || !gdprAcceptedAt) {
    throw createError({ statusCode: 400, statusMessage: 'Il consenso esplicito all\'Informativa Privacy (GDPR) con timestamp è obbligatorio.' })
  }

  const answer = Number(body?.captchaAnswer)
  const expected = Number(body?.captchaExpected)
  if (Number.isNaN(answer) || answer !== expected) {
    throw createError({ statusCode: 400, statusMessage: 'Verifica DKP Kernel Captcha non superata.' })
  }

  const clientIp = getTrustedClientIp(event)
  const ipHash = createHash('sha256').update(`dkp-contact:${clientIp}`).digest('hex').slice(0, 24)

  let ticketId: number | null = null
  const db = await getDb()
  if (db) {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS contact_messages (
        id SERIAL PRIMARY KEY,
        name VARCHAR(160) NOT NULL,
        email VARCHAR(255) NOT NULL,
        subject VARCHAR(200) NOT NULL,
        message TEXT NOT NULL,
        gdpr_consent BOOLEAN NOT NULL DEFAULT TRUE,
        gdpr_accepted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        status VARCHAR(32) NOT NULL DEFAULT 'NEW',
        ip_hash VARCHAR(64),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `).catch(() => null)

    const insRes: any = await db.execute(sql`
      INSERT INTO contact_messages (name, email, subject, message, gdpr_consent, gdpr_accepted_at, status, ip_hash, created_at)
      VALUES (${name}, ${email}, ${subject}, ${message}, ${gdprConsent}, ${gdprAcceptedAt}::timestamptz, 'NEW', ${ipHash}, NOW())
      RETURNING id;
    `).catch(() => null)

    const rows = Array.isArray(insRes) ? insRes : (insRes?.rows || [])
    ticketId = rows[0]?.id ? Number(rows[0].id) : null
  }

  const adminRecipient = String(process.env.ADMIN_ALERT_EMAIL || 'support@devkernelpulse.org').trim()
  await sendSentinelEmailDetailed({
    to: adminRecipient,
    subject: `[Contact #${ticketId ?? 'NEW'}] ${subject} — ${name}`,
    category: 'security_alert',
    recipientUsername: 'alexdpl',
    sentinelName: 'sentinel_ai',
    headline: `Nuovo messaggio da ${name} (${email})`,
    bodyMarkdown: `**Oggetto:** ${subject}\n**Consenso GDPR:** ${gdprAcceptedAt}\n**Ticket ID:** #${ticketId ?? 'n/a'}\n\n---\n${message}`,
    actionUrl: 'https://devkernelpulse.org/admin/mail'
  }).catch(() => null)

  return {
    success: true,
    ticketId,
    message: `Messaggio inviato al Kernel DKP${ticketId ? ` (Ticket #${ticketId})` : ''}! Consenso GDPR registrato (${gdprAcceptedAt}).`
  }
})