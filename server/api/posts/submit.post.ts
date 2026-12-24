// server/api/posts/submit.post.ts
import { defineEventHandler, readBody, setResponseStatus } from 'h3'
import { eq, sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { posts, users, xpTransactions } from '~~/server/db/schema'
import { extractDkpUserFromEvent } from '~~/server/utils/session'
import { sanitizeUrl } from '~~/server/utils/sanitizer'

export default defineEventHandler(async (event) => {
  const sessionUser = extractDkpUserFromEvent(event)
  const sessionUserId = Number(sessionUser?.id || 0)
  if (!Number.isSafeInteger(sessionUserId) || sessionUserId <= 0) {
    setResponseStatus(event, 401)
    return { success: false, error: 'Autenticazione richiesta per pubblicare contenuti.' }
  }

  const body = (await readBody(event).catch(() => ({}))) || {}
  const { title, url, text, type } = body
  const cleanTitle = String(title || '').trim()
  const cleanUrl = typeof url === 'string' ? url.trim() : ''
  const cleanText = typeof text === 'string' ? text : ''
  const cleanType = String(type || 'news').trim().toLowerCase()

  if (cleanTitle.length < 3) {
    setResponseStatus(event, 400)
    return { success: false, error: 'Il titolo deve contenere almeno 3 caratteri.' }
  }

  let safePostUrl: string | null = null
  if (cleanType === 'job' || cleanType === 'jobs') {
    if (!cleanUrl || !/^https:\/\//i.test(cleanUrl)) {
      return { success: false, error: 'I post di tipo Job richiedono un URL aziendale ufficiale in HTTPS.' }
    }
    const spamDomains = ['bit.ly', 'tinyurl.com', 't.co', 'goo.gl', 'ow.ly']
    if (spamDomains.some((domain) => cleanUrl.toLowerCase().includes(domain))) {
      return { success: false, error: 'Anti-Spam DKP: Non sono ammessi link accorciati.' }
    }
    if (cleanText.trim().length < 50) {
      return { success: false, error: 'Anti-Spam DKP: L offerta di lavoro deve includere una descrizione dettagliata.' }
    }
    const sanitizedJob = sanitizeUrl(cleanUrl, cleanTitle)
    if (sanitizedJob.isInternal) {
      return { success: false, error: 'URL Job non valido.' }
    }
    safePostUrl = sanitizedJob.url
  } else if (cleanUrl) {
    const sanitized = sanitizeUrl(cleanUrl, cleanTitle)
    safePostUrl = sanitized.isInternal && !/^https?:\/\//i.test(cleanUrl) ? null : sanitized.url
  }

  const db = await getDb()
  if (!db) {
    setResponseStatus(event, 503)
    return { success: false, error: 'Database temporaneamente non disponibile.' }
  }

  try {
    const userList = await db.select().from(users).where(eq(users.id, sessionUserId)).limit(1)
    if (userList.length === 0) {
      setResponseStatus(event, 401)
      return { success: false, error: 'Utente non trovato nel database.' }
    }
    const user = userList[0]

    const newPost = await db.insert(posts).values({
      title: cleanTitle,
      url: safePostUrl,
      content: cleanText || null,
      type: cleanType || 'news',
      userId: user.id,
      points: 1,
      commentsCount: 0
    }).returning()

    const xpReward = 15
    await db.update(users)
      .set({ xp: sql`COALESCE(${users.xp}, 0) + ${xpReward}` })
      .where(eq(users.id, user.id))

    await db.execute(sql`
      UPDATE wallet
      SET xp_balance = COALESCE(xp_balance, 0) + ${xpReward},
          earned_xp = COALESCE(earned_xp, 0) + ${xpReward},
          updated_at = NOW()
      WHERE user_id = ${user.id};
    `).catch(() => null)

    await db.insert(xpTransactions).values({
      userId: user.id,
      action: `CREATE_HN_POST_${(cleanType || 'news').toUpperCase()}`,
      points: xpReward
    })

    return {
      success: true,
      message: `Contenuto pubblicato con successo! Hai guadagnato +${xpReward} XP.`,
      post: newPost[0],
      xpAwarded: xpReward
    }
  } catch (err: any) {
    console.error('Errore pubblicazione HN:', err)
    setResponseStatus(event, 500)
    return { success: false, error: err?.message || 'Errore interno.' }
  }
})
