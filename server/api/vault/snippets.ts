// server/api/vault/snippets.ts
import { defineEventHandler, getMethod, readBody, getQuery, createError } from 'h3'
import { extractDkpUserFromEvent } from '~~/server/utils/session'

export default defineEventHandler(async (event) => {
  const sessionUser = extractDkpUserFromEvent(event)
  const userId = Number(sessionUser?.id || 0)
  if (!Number.isSafeInteger(userId) || userId <= 0) {
    throw createError({ statusCode: 401, statusMessage: 'Autenticazione richiesta.' })
  }

  const method = getMethod(event)
  const storage = useStorage('db:vault:snippets')
  const userStorageKey = `user:${userId}`

  if (method === 'GET') {
    const existing = await storage.getItem<any[]>(userStorageKey) || [
      {
        id: 'snip-101',
        name: 'DKP Auth Interceptor',
        language: 'TypeScript',
        code: 'export default defineNuxtRouteMiddleware((to) => { ... })',
        source: 'Terminal Shell',
        createdAt: new Date().toISOString()
      }
    ]
    return { success: true, data: existing }
  }

  if (method === 'POST') {
    const body = (await readBody(event)) || {}
    const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 120) : ''
    const code = typeof body?.code === 'string' ? body.code.slice(0, 50_000) : ''
    if (!name || !code.trim()) {
      throw createError({ statusCode: 400, statusMessage: 'Snippet non valido.' })
    }

    const currentList = await storage.getItem<any[]>(userStorageKey) || []
    const newSnippet = {
      id: `snip-${Date.now()}`,
      name,
      language: typeof body?.language === 'string' && body.language.trim() ? body.language.trim().slice(0, 40) : 'Plain Text',
      code,
      source: typeof body?.source === 'string' && body.source.trim() ? body.source.trim().slice(0, 80) : 'Neural Playground',
      createdAt: new Date().toISOString()
    }

    currentList.unshift(newSnippet)
    await storage.setItem(userStorageKey, currentList)

    return { success: true, snippet: newSnippet }
  }

  if (method === 'DELETE') {
    const query = getQuery(event)
    const id = typeof query.id === 'string' ? query.id.trim() : ''
    if (!id) throw createError({ statusCode: 400, statusMessage: 'ID snippet mancante.' })

    let currentList = await storage.getItem<any[]>(userStorageKey) || []
    currentList = currentList.filter(s => s.id !== id)
    await storage.setItem(userStorageKey, currentList)

    return { success: true, deletedId: id }
  }
})
