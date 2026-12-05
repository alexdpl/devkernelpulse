// server/api/admin/crawler/run.post.ts
import { defineEventHandler, readBody, createError, setResponseHeader } from 'h3'
import { getDb } from '~~/server/utils/db'
import { verifyAdminOrCronAuth } from '~~/server/utils/cronAuth'
import { runDkpSectionCrawler } from '~~/server/utils/dkpCrawlerService'

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store, no-cache, must-revalidate')
  const db = await getDb()
  if (!db) {
    throw createError({ statusCode: 500, statusMessage: 'Database Neon non disponibile' })
  }

  await verifyAdminOrCronAuth(event, db)

  try {
    const body = await readBody(event).catch(() => ({}))
    const section = (body?.section || 'all') as any
    const limit = Math.min(30, Math.max(5, parseInt(body?.limit, 10) || 12))

    const result = await runDkpSectionCrawler(section, limit)

    return {
      ...result,
      message: `Crawler eseguito su "${String(section).toUpperCase()}": ${result.inserted} news/feed in ${result.tableUsed}, ${result.jobsSynced} offerte tech salvate in jobs!`
    }
  } catch (err: any) {
    if (err.statusCode) throw err
    console.error('[CRAWLER API ERROR]:', err?.message)
    throw createError({
      statusCode: 500,
      statusMessage: err?.message || 'Errore durante l\'esecuzione del DKP Crawler Engine'
    })
  }
})
