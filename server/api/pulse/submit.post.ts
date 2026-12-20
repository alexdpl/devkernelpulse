// server/api/pulse/submit.post.ts
import { defineEventHandler, readBody, createError, setResponseHeaders } from 'h3'
import { sql } from 'drizzle-orm'
import { createHash, randomInt } from 'node:crypto'
import { getDb } from '~~/server/utils/db'
import { extractDkpUserFromEvent } from '~~/server/utils/session'
import { grantUserXp } from '~~/server/utils/dkpGamification'
import { runSentinelPipeline } from '~~/server/utils/sentinelNetwork'

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

function normalizePulseType(rawType: any): 'news' | 'ask' | 'show' | 'jobs' {
  const t = String(rawType || 'news').trim().toLowerCase()
  if (t === 'ask' || t.includes('ask')) return 'ask'
  if (t === 'show' || t.includes('show')) return 'show'
  if (t === 'job' || t === 'jobs' || t.includes('job')) return 'jobs'
  return 'news'
}

function slugifyTitle(raw: string): string {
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
  setResponseHeaders(event, {
    'X-Cloud-Region': 'europe-west4',
    'Cache-Control': 'no-cache, no-store, must-revalidate'
  })

  try {
    const body = await readBody(event)
    if (body?.websiteHoneypot) {
      return { success: true, message: 'Segnale ricevuto.' }
    }

    const sessionUser = extractDkpUserFromEvent(event)
    if (!sessionUser || !Number.isSafeInteger(Number(sessionUser.id)) || Number(sessionUser.id) <= 0) {
      throw createError({
        statusCode: 401,
        statusMessage: 'Autenticazione richiesta per pubblicare su DKP Pulse.'
      })
    }

    const title = String(body?.title || '').trim()
    const rawUrl = String(body?.url || '').trim()
    const content = String(body?.content || body?.text || '').trim()
    const type = normalizePulseType(body?.type)
    const notarizeSha256 = Boolean(body?.notarize)

    if (!title || title.length < 5) {
      throw createError({ statusCode: 400, statusMessage: 'Il titolo deve contenere almeno 5 caratteri.' })
    }

    if ((type === 'ask' || type === 'jobs') && !content && !rawUrl) {
      throw createError({
        statusCode: 400,
        statusMessage: `Inserisci una descrizione o un link per pubblicare nella sezione ${type.toUpperCase()}.`
      })
    }

    if (rawUrl && !/^https?:\/\/.+/i.test(rawUrl)) {
      throw createError({ statusCode: 400, statusMessage: 'URL non valido: deve iniziare con http:// o https://' })
    }

    const db = await getDb()
    if (!db) {
      throw createError({ statusCode: 500, statusMessage: 'Database Neon non disponibile.' })
    }

    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS hn_stories (
        id SERIAL PRIMARY KEY,
        hn_id BIGINT UNIQUE,
        slug VARCHAR(220) UNIQUE,
        title TEXT NOT NULL,
        url TEXT,
        original_url TEXT,
        domain VARCHAR(255),
        type VARCHAR(32) DEFAULT 'news',
        category VARCHAR(64) DEFAULT 'news',
        content TEXT,
        author VARCHAR(120),
        hn_by VARCHAR(120),
        author_id INTEGER,
        points INTEGER DEFAULT 1,
        hn_points INTEGER DEFAULT 1,
        comments_count INTEGER DEFAULT 0,
        xp_awarded INTEGER DEFAULT 0,
        vault_hash VARCHAR(128),
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `).catch(() => null)

    await db.execute(sql`ALTER TABLE hn_stories ALTER COLUMN hn_id DROP NOT NULL;`).catch(() => null)
    await db.execute(sql`ALTER TABLE hn_stories ALTER COLUMN slug DROP NOT NULL;`).catch(() => null)
    await db.execute(sql`
      ALTER TABLE hn_stories
        ADD COLUMN IF NOT EXISTS slug VARCHAR(220),
        ADD COLUMN IF NOT EXISTS url TEXT,
        ADD COLUMN IF NOT EXISTS original_url TEXT,
        ADD COLUMN IF NOT EXISTS domain VARCHAR(255),
        ADD COLUMN IF NOT EXISTS type VARCHAR(32) DEFAULT 'news',
        ADD COLUMN IF NOT EXISTS category VARCHAR(64) DEFAULT 'news',
        ADD COLUMN IF NOT EXISTS content TEXT,
        ADD COLUMN IF NOT EXISTS author VARCHAR(120),
        ADD COLUMN IF NOT EXISTS hn_by VARCHAR(120),
        ADD COLUMN IF NOT EXISTS author_id INTEGER,
        ADD COLUMN IF NOT EXISTS points INTEGER DEFAULT 1,
        ADD COLUMN IF NOT EXISTS hn_points INTEGER DEFAULT 1,
        ADD COLUMN IF NOT EXISTS comments_count INTEGER DEFAULT 0,
        ADD COLUMN IF NOT EXISTS xp_awarded INTEGER DEFAULT 0,
        ADD COLUMN IF NOT EXISTS vault_hash VARCHAR(128),
        ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();
    `).catch(() => null)

    const author = String(sessionUser.username || 'community_user').trim().replace(/^@+/, '')
    const authorId = Number(sessionUser.id)

    let domain = 'devkernelpulse.org'
    if (rawUrl) {
      try {
        const parsedUrl = new URL(rawUrl)
        domain = parsedUrl.hostname.replace(/^www\./, '')
      } catch {}
    }

    const xpMap: Record<'news' | 'ask' | 'show' | 'jobs', number> = {
      news: 15,
      ask: 20,
      show: 30,
      jobs: 25
    }
    const xpBonus = xpMap[type] + (notarizeSha256 ? 15 : 0)

    const syntheticHnId = -(Date.now() * 100 + randomInt(0, 100))
    const storySlug = slugifyTitle(title)
    const safeUrl = rawUrl || `https://devkernelpulse.org/item/${storySlug}`
    const vaultHash = notarizeSha256
      ? createHash('sha256')
          .update(`DKP-PULSE|${type}|${author}|${title}|${safeUrl}|${content}|${Date.now()}`)
          .digest('hex')
      : null

    const insertRes = await db.execute(sql`
      INSERT INTO hn_stories (
        hn_id, slug, title, url, original_url, domain, type, category,
        content, author, hn_by, author_id, points, hn_points,
        comments_count, xp_awarded, vault_hash, created_at
      )
      VALUES (
        ${syntheticHnId},
        ${storySlug},
        ${title},
        ${safeUrl},
        ${safeUrl},
        ${domain},
        ${type},
        ${type},
        ${content || null},
        ${author},
        ${author},
        ${authorId},
        1,
        1,
        0,
        ${xpBonus},
        ${vaultHash},
        NOW()
      )
      RETURNING
        id,
        slug,
        title,
        COALESCE(url, original_url) AS url,
        domain,
        COALESCE(type, category, 'news') AS type,
        content,
        COALESCE(author, hn_by) AS author,
        author_id AS "authorId",
        COALESCE(points, hn_points, 1) AS points,
        comments_count AS "commentsCount",
        xp_awarded AS "xpAwarded",
        vault_hash AS "vaultHash",
        created_at AS "createdAt";
    `)

    const createdStory = extractRows(insertRes)[0] || null

    if (authorId && authorId > 0) {
      await grantUserXp(db, {
        userId: authorId,
        points: xpBonus,
        action: `Pulse HN [${type.toUpperCase()}]: ${title.slice(0, 60)}`,
        sourceType: 'earned',
        trackStreak: true
      }).catch(async () => {
        await db.execute(sql`
          UPDATE users SET xp = COALESCE(xp, 0) + ${xpBonus} WHERE id = ${authorId};
        `).catch(() => null)
      })

      if (vaultHash && createdStory?.id) {
        await db.execute(sql`
          INSERT INTO vault_certs (user_id, tool_type, title, hash, created_at)
          VALUES (${authorId}, ${`PULSE_${type.toUpperCase()}`}, ${title}, ${vaultHash}, NOW());
        `).catch(() => null)
      }
    }

    if (createdStory?.id) {
      void runSentinelPipeline({
        targetType: 'post',
        targetId: Number(createdStory.id),
        postId: Number(createdStory.id),
        sectionSlug: type,
        authorId: authorId || 0,
        authorUsername: author,
        content: `${title}\n${content}`
      }).catch(() => {})
    }

    return {
      success: true,
      message: `Segnale pubblicato su ${type.toUpperCase()}! Accredito di +${xpBonus} XP completato.`,
      xpGranted: xpBonus,
      vaultHash,
      data: createdStory
    }
  } catch (err: any) {
    console.error('[PULSE SUBMIT ERROR]', err)
    if (err?.statusCode) throw err
    throw createError({
      statusCode: 500,
      statusMessage: err?.message || 'Errore durante la pubblicazione nel Kernel DKP.'
    })
  }
})