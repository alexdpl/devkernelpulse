// server/api/vault/poc.ts
import { extractDkpUserFromEvent } from '~~/server/utils/session'

export default defineEventHandler(async (event) => {
  const sessionUser = extractDkpUserFromEvent(event)
  const userId = Number(sessionUser?.id || 0)
  if (!Number.isSafeInteger(userId) || userId <= 0) {
    throw createError({ statusCode: 401, statusMessage: 'Autenticazione richiesta.' })
  }

  const method = getMethod(event)
  const storage = useStorage('db:vault:poc')
  const userStorageKey = `user:${userId}`

  if (method === 'GET') {
    const existing = (await storage.getItem<any[]>(userStorageKey)) || []
    return { success: true, data: existing }
  }

  if (method === 'POST') {
    const body = (await readBody(event).catch(() => ({}))) || {}
    const repo = String(body?.repo || '').trim()
    const hash = String(body?.hash || '').trim()
    if (!repo || !hash) {
      throw createError({ statusCode: 400, statusMessage: 'Parametri incompleti per il salvataggio PoC.' })
    }

    const currentList = (await storage.getItem<any[]>(userStorageKey)) || []
    const newCert = {
      id: `poc-${Date.now()}`,
      repo,
      hash,
      badge: String(body?.badge || '🌱 Developer'),
      karmaScore: Math.max(0, Math.trunc(Number(body?.karmaScore || 0))),
      createdAt: new Date().toISOString()
    }

    currentList.unshift(newCert)
    await storage.setItem(userStorageKey, currentList)

    return { success: true, cert: newCert }
  }
})
