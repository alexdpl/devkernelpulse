import { defineEventHandler, readBody, createError } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { extractDkpUserFromEvent } from '~~/server/utils/session'
import { sentinelAuditCrawlerItem } from '~~/server/utils/dkpCrawlerService'
import { resolveNewsTable } from '~~/server/utils/dkpNewsRepo'

function slugifyNewsTitle(raw: string): string {
  const base = String(raw || 'signal')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72)
  return `${base || 'signal'}-${Date.now().toString(36)}`
}

export default defineEventHandler(async (event) => {
  const user = extractDkpUserFromEvent(event) || (event.context?.user as any) || null
  if (!user || !user.id) {
    throw createError({ statusCode: 401, statusMessage: 'Effettua il login per inviare un link e guadagnare +25 XP.' })
  }

  const body = await readBody(event)
  const title = String(body?.title || '').trim()
  const rawUrl = String(body?.url || '').trim()
  const channel = ['feed', 'ask', 'show', 'jobs'].includes(String(body?.channel)) ? String(body.channel) : 'feed'

  if (title.length < 6) {
    throw createError({ statusCode: 400, statusMessage: 'Inserisci un titolo tecnico di almeno 6 caratteri.' })
  }

  let domain = 'devkernelpulse.org'
  let cleanUrl = rawUrl || '/ask'
  if (rawUrl) {
    try {
      const parsed = new URL(rawUrl.startsWith('http') ? rawUrl : `https://${rawUrl}`)
      cleanUrl = parsed.toString()
      domain = parsed.hostname.replace(/^www\./, '')
    } catch {
      throw createError({ statusCode: 400, statusMessage: 'URL non valido.' })
    }
  }

  const authorName = String(user.username || 'dkp_builder').trim().replace(/^@+/, '')
  const externalId = `user-${user.id}-${Date.now()}`
  const audit = sentinelAuditCrawlerItem({
    externalId,
    title,
    url: cleanUrl,
    domain,
    author: authorName,
    points: 5,
    commentsCount: 0,
    feedChannel: channel as any,
    sourceProvider: 'HN',
    tags: ['community', channel]
  })

  if (!audit.approved) {
    throw createError({ statusCode: 400, statusMessage: `Bloccato da ${audit.sentinelHandle}: ${audit.reason}` })
  }

  const db = await getDb()
  const meta = await resolveNewsTable()
  if (!db || !meta) throw createError({ statusCode: 500, statusMessage: 'Database non disponibile.' })

  const tblIdent = sql.identifier(meta.tableName)
  const cols = meta.columns
  const authorCol = cols.has('author') ? 'author' : (cols.has('by') ? 'by' : null)
  const scoreCol = cols.has('points') ? 'points' : (cols.has('score') ? 'score' : null)
  const storySlug = slugifyNewsTitle(title)
  const syntheticHnId = -(Math.floor(Date.now() / 100) * 100 + Math.floor(Math.random() * 99))

  const insertCols = [sql.identifier('title')]
  const insertVals = [sql`${title}`]

  if (cols.has('url')) { insertCols.push(sql.identifier('url')); insertVals.push(sql`${cleanUrl}`) }
  if (cols.has('original_url')) { insertCols.push(sql.identifier('original_url')); insertVals.push(sql`${cleanUrl}`) }
  if (cols.has('slug')) { insertCols.push(sql.identifier('slug')); insertVals.push(sql`${storySlug}`) }
  if (cols.has('hn_id')) { insertCols.push(sql.identifier('hn_id')); insertVals.push(sql`${syntheticHnId}`) }
  if (cols.has('external_id')) { insertCols.push(sql.identifier('external_id')); insertVals.push(sql`${externalId}`) }
  if (cols.has('feed_channel')) { insertCols.push(sql.identifier('feed_channel')); insertVals.push(sql`${channel}`) }
  if (cols.has('category')) { insertCols.push(sql.identifier('category')); insertVals.push(sql`${channel}`) }
  if (cols.has('type')) { insertCols.push(sql.identifier('type')); insertVals.push(sql`${channel === 'feed' ? 'news' : channel}`) }
  if (cols.has('source_provider')) { insertCols.push(sql.identifier('source_provider')); insertVals.push(sql`${'COMMUNITY_LINK'}`) }
  if (cols.has('sentinel_verified')) { insertCols.push(sql.identifier('sentinel_verified')); insertVals.push(sql`TRUE`) }
  if (cols.has('sentinel_hash')) { insertCols.push(sql.identifier('sentinel_hash')); insertVals.push(sql`${audit.sha256}`) }
  if (cols.has('domain')) { insertCols.push(sql.identifier('domain')); insertVals.push(sql`${domain}`) }
  if (authorCol) { insertCols.push(sql.identifier(authorCol)); insertVals.push(sql`${authorName}`) }
  if (cols.has('hn_by')) { insertCols.push(sql.identifier('hn_by')); insertVals.push(sql`${authorName}`) }
  if (cols.has('author_id') && Number(user.id) > 0) { insertCols.push(sql.identifier('author_id')); insertVals.push(sql`${Number(user.id)}`) }
  if (scoreCol) { insertCols.push(sql.identifier(scoreCol)); insertVals.push(sql`5`) }
  if (cols.has('hn_points')) { insertCols.push(sql.identifier('hn_points')); insertVals.push(sql`5`) }
  if (cols.has('created_at')) { insertCols.push(sql.identifier('created_at')); insertVals.push(sql`NOW()`) }

  try {
    await db.execute(sql`
      INSERT INTO ${tblIdent} (${sql.join(insertCols, sql`, `)})
      VALUES (${sql.join(insertVals, sql`, `)});
    `)
  } catch (err: any) {
    console.error('[NEWS SUBMIT ERROR]', err)
    throw createError({
      statusCode: 500,
      statusMessage: 'Impossibile salvare il segnale in questo momento. Riprova tra qualche secondo.'
    })
  }

  await db.execute(sql`
    UPDATE users
    SET xp = COALESCE(xp, 0) + 25,
        karma = COALESCE(karma, 0) + 5
    WHERE id = ${Number(user.id)};
  `).catch(() => null)

  return {
    success: true,
    xpAwarded: 25,
    sentinelVerifiedBy: audit.sentinelHandle,
    sha256: audit.sha256,
    message: 'Link pubblicato e verificato da @sentinel_ai! Hai guadagnato +25 XP.'
  }
})
