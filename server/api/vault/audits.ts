// server/api/vault/audits.ts
import { extractDkpUserFromEvent } from '~~/server/utils/session'

export default defineEventHandler(async (event) => {
  const sessionUser = extractDkpUserFromEvent(event)
  const userId = Number(sessionUser?.id || 0)
  if (!Number.isSafeInteger(userId) || userId <= 0) {
    throw createError({ statusCode: 401, statusMessage: 'Autenticazione richiesta.' })
  }

  const method = getMethod(event)
  const storage = useStorage('db:vault:audits')
  const userStorageKey = `user:${userId}`

  if (method === 'GET') {
    const existing = (await storage.getItem<any[]>(userStorageKey)) || []
    return { success: true, data: existing }
  }

  if (method === 'POST') {
    const body = (await readBody(event).catch(() => ({}))) || {}
    const targetFile = String(body?.targetFile || '').trim()
    const score = Number(body?.score)
    if (!targetFile || !Number.isFinite(score) || score < 0 || score > 100) {
      throw createError({ statusCode: 400, statusMessage: 'Parametri report audit non validi (targetFile e score 0..100).' })
    }

    const currentList = (await storage.getItem<any[]>(userStorageKey)) || []
    const newAudit = {
      id: `audit-${Date.now()}`,
      targetFile,
      score,
      status: score >= 90 ? 'SECURE' : score >= 70 ? 'WARNING' : 'CRITICAL',
      issuesFound: Math.max(0, Math.trunc(Number(body?.issuesFound || 0))),
      summary: String(body?.summary || 'Audit registrato da AI Code Scanner v2.'),
      createdAt: new Date().toISOString()
    }

    currentList.unshift(newAudit)
    await storage.setItem(userStorageKey, currentList)

    return { success: true, audit: newAudit }
  }
})
