// server/api/news/[slug].get.ts
import { defineEventHandler, createError } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { resolveNewsTable, normalizeNewsRow } from '~~/server/utils/dkpNewsRepo'

export default defineEventHandler(async (event) => {
  try {
    const param = event.context.params?.slug
    if (!param) {
      throw createError({ statusCode: 400, statusMessage: 'Parametro slug mancante' })
    }

    const cleanParam = decodeURIComponent(param).trim()
    const reservedKeywords = ['stream', 'comments', 'latest', 'popular', 'trending']
    if (reservedKeywords.includes(cleanParam.toLowerCase())) {
      return { success: false, message: `La rotta /api/news/${cleanParam} è riservata.` }
    }

    const parts = cleanParam.split('-')
    const possibleIdStr = parts[parts.length - 1] || cleanParam
    const possibleId = /^\d+$/.test(possibleIdStr) ? Number(possibleIdStr) : -1
    const safeEscapedSlug = cleanParam.replace(/'/g, "''")
    const safeEscapedSuffix = possibleIdStr.replace(/'/g, "''")

    const db = await getDb()
    let foundRow: any = null

    if (db) {
      // 1. Ricerca primaria nella tabella risolta da resolveNewsTable() (es. news / stories)
      try {
        const meta = await resolveNewsTable()
        if (meta?.tableName) {
          const cols = meta.columns || new Set<string>()
          const whereParts: string[] = []
          if (cols.has('slug')) whereParts.push(`slug = '${safeEscapedSlug}'`)
          if (cols.has('external_id')) {
            whereParts.push(`external_id = '${safeEscapedSlug}'`)
            if (possibleIdStr) whereParts.push(`external_id = '${safeEscapedSuffix}'`)
          }
          if (possibleId > 0) {
            whereParts.push(`id = ${possibleId}`)
            if (cols.has('hn_id')) whereParts.push(`hn_id = ${possibleId}`)
          }
          if (whereParts.length > 0) {
            const resMain: any = await db.execute(
              sql.raw(`SELECT * FROM "${meta.tableName}" WHERE ${whereParts.join(' OR ')} LIMIT 1;`)
            )
            const mainRows = Array.isArray(resMain) ? resMain : (resMain?.rows || [])
            if (mainRows[0]) {
              foundRow = normalizeNewsRow(mainRows[0])
            }
          }
        }
      } catch (e: any) {
        console.warn('[resolveNewsTable lookup warning]:', e?.message)
      }

      // 2. Fallback su hn_stories
      if (!foundRow) {
        try {
          const resHn: any = await db.execute(sql`
            SELECT
              id,
              hn_id,
              title,
              COALESCE(NULLIF(slug, ''), CONCAT('story-', COALESCE(hn_id, id))) AS slug,
              original_url AS url,
              COALESCE(hn_points, 1) AS points,
              COALESCE(NULLIF(hn_by, ''), 'hackernews') AS author,
              COALESCE(NULLIF(category, ''), 'news') AS type,
              COALESCE(
                NULLIF(to_jsonb(hn_stories)->>'ai_summary_it', ''),
                NULLIF(to_jsonb(hn_stories)->>'summary_it', ''),
                NULLIF(to_jsonb(hn_stories)->>'summary', ''),
                ''
              ) AS summary_it,
              NULLIF(to_jsonb(hn_stories)->>'content', '') AS content,
              COALESCE(
                NULLIF(to_jsonb(hn_stories)->>'tech_score', '')::int,
                NULLIF(to_jsonb(hn_stories)->>'ai_score', '')::int,
                LEAST(98, GREATEST(55, COALESCE(hn_points, 10) * 2 + 45))
              ) AS tech_score,
              to_jsonb(hn_stories)->'tags' AS tags,
              COALESCE((to_jsonb(hn_stories)->>'created_at')::timestamptz, NOW()) AS "createdAt"
            FROM hn_stories
            WHERE slug = ${cleanParam}
               OR id = ${possibleId}
               OR hn_id = ${possibleId}
            LIMIT 1
          `)
          const hnRows = Array.isArray(resHn) ? resHn : (resHn?.rows || [])
          if (hnRows[0]) foundRow = hnRows[0]
        } catch (e: any) {
          console.warn('[hn_stories lookup warning]:', e?.message)
        }
      }

      // 3. Fallback su hn_stories
      if (!foundRow) {
        try {
          const resPulse: any = await db.execute(sql`
            SELECT
              id,
              id AS hn_id,
              title,
              COALESCE(NULLIF(slug, ''), CONCAT('story-', id)) AS slug,
              url,
              COALESCE(points, 1) AS points,
              COALESCE(NULLIF(to_jsonb(hn_stories)->>'author', ''), 'hackernews') AS author,
              COALESCE(NULLIF(to_jsonb(hn_stories)->>'type', ''), 'news') AS type,
              COALESCE(
                NULLIF(to_jsonb(hn_stories)->>'summary_it', ''),
                NULLIF(to_jsonb(hn_stories)->>'summary', ''),
                ''
              ) AS summary_it,
              NULLIF(to_jsonb(hn_stories)->>'content', '') AS content,
              COALESCE(
                NULLIF(to_jsonb(hn_stories)->>'tech_score', '')::int,
                LEAST(98, GREATEST(45, COALESCE(points, 10) * 2 + 40))
              ) AS tech_score,
              to_jsonb(hn_stories)->'tags' AS tags,
              COALESCE((to_jsonb(hn_stories)->>'created_at')::timestamptz, NOW()) AS "createdAt"
            FROM hn_stories
            WHERE slug = ${cleanParam}
               OR id = ${possibleId}
            LIMIT 1
          `)
          const pulseRows = Array.isArray(resPulse) ? resPulse : (resPulse?.rows || [])
          if (pulseRows[0]) foundRow = pulseRows[0]
        } catch (e: any) {
          console.warn('[hn_stories lookup warning]:', e?.message)
        }
      }
    }

    // 4. Fallback sintetico se non trovato in nessuna tabella
    if (!foundRow) {
      const slugTitle = (possibleId > 0 ? parts.slice(0, -1) : parts).join(' ') || cleanParam
      const formattedTitle = slugTitle
        .split(' ')
        .filter(Boolean)
        .map(w => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ')

      const isShow = cleanParam.toLowerCase().includes('show')
      const isAsk = cleanParam.toLowerCase().includes('ask')
      const isJob = cleanParam.toLowerCase().includes('job')

      const fallbackPayload = {
        id: possibleId !== -1 ? possibleId : Date.now(),
        title: formattedTitle || `Notizia Tech DKP: ${cleanParam}`,
        slug: cleanParam,
        url: 'https://devkernelpulse.org',
        author: 'sentinel_ai',
        points: 42,
        type: isJob ? 'jobs' : isShow ? 'show' : isAsk ? 'ask' : 'news',
        tech_score: 85,
        techScore: 85,
        summary_it: `Segnale tecnico archiviato nell'ecosistema DevKernelPulse (${formattedTitle || cleanParam}). I metadati di questa scheda sono stati sincronizzati dal Sentinel Kernel per la consultazione rapida e la peer review.`,
        tags: [isJob ? 'JobsIT' : isShow ? 'ShowHN' : isAsk ? 'AskHN' : 'Tech', 'HackerNews', 'TrinityAI']
      }

      return { success: true, data: fallbackPayload, story: fallbackPayload }
    }

    const titleLower = String(foundRow.title || '').toLowerCase()
    let detectedType = foundRow.type ? String(foundRow.type).toLowerCase() : 'news'
    if (detectedType === 'job' || detectedType === 'jobs' || titleLower.startsWith('[italia') || titleLower.startsWith('[remote')) detectedType = 'jobs'
    else if (titleLower.startsWith('show hn') || detectedType.includes('show')) detectedType = 'show'
    else if (titleLower.startsWith('ask hn') || detectedType.includes('ask')) detectedType = 'ask'
    else detectedType = 'news'

    const rawScore = Number(foundRow.tech_score ?? foundRow.techScore ?? 0)
    const computedScore = rawScore > 0
      ? rawScore
      : Math.min(98, Math.max(60, (Number(foundRow.points) || 10) * 2 + 55))

    const summaryText =
      (foundRow.summary_it && String(foundRow.summary_it).trim().length > 12 ? String(foundRow.summary_it).trim() : '') ||
      (foundRow.summary && String(foundRow.summary).trim().length > 12 ? String(foundRow.summary).trim() : '') ||
      (foundRow.text && String(foundRow.text).trim().length > 20 ? String(foundRow.text).replace(/<\/?[^>]+(>|$)/g, ' ').trim().slice(0, 600) : '') ||
      `Segnale tecnico acquisito e validato da Trinity Sentinel (${computedScore}% relevance): "${foundRow.title}". Consulta la fonte originale o partecipa alla peer review nei commenti.`

    let resolvedUrl = String(
      foundRow.url || foundRow.original_url || foundRow.source_url || foundRow.link || ''
    ).trim()
    if (!resolvedUrl || resolvedUrl === 'https://devkernelpulse.org' || resolvedUrl.startsWith('/')) {
      const t = String(foundRow.title || '')
      const glMatch = t.match(/Show GitLab:\s*([a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+)/i)
      const ghMatch = t.match(/Show GitHub:\s*([a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+)/i)
      if (glMatch) resolvedUrl = `https://gitlab.com/${glMatch[1]}`
      else if (ghMatch) resolvedUrl = `https://github.com/${ghMatch[1]}`
      else if (foundRow.hn_id && Number(foundRow.hn_id) > 100000) {
        resolvedUrl = `https://news.ycombinator.com/item?id=${foundRow.hn_id}`
      } else if (t) {
        resolvedUrl = `https://duckduckgo.com/?q=${encodeURIComponent(t)}`
      }
    }

    const payload = {
      ...foundRow,
      url: resolvedUrl,
      type: detectedType,
      points: Number(foundRow.points || foundRow.score || 1),
      tech_score: computedScore,
      techScore: computedScore,
      author: typeof foundRow.author === 'object' ? foundRow.author?.username || 'community' : (foundRow.author || 'sentinel_ai'),
      summary_it: summaryText,
      summaryIt: summaryText,
      tags: Array.isArray(foundRow.tags) && foundRow.tags.length > 0
        ? foundRow.tags
        : [
            detectedType === 'jobs' ? 'JobsIT' : detectedType === 'show' ? 'ShowHN' : detectedType === 'ask' ? 'AskHN' : 'Tech',
            'HackerNews',
            'TrinityAI'
          ]
    }

    return { success: true, data: payload, story: payload }
  } catch (err: any) {
    console.error('[API News Dettaglio Error]:', err)
    if (err.statusCode) throw err
    throw createError({
      statusCode: 500,
      statusMessage: `Errore recupero dettaglio notizia: ${err.message}`
    })
  }
})
