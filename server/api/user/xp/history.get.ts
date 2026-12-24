// server/api/user/xp/history.get.ts
import { defineEventHandler, setResponseStatus } from 'h3'
import { eq, desc } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { xpTransactions } from '~~/server/db/schema'
import { extractDkpUserFromEvent } from '~~/server/utils/session'

export default defineEventHandler(async (event) => {
  const sessionUser = extractDkpUserFromEvent(event)
  const userId = Number(sessionUser?.id || 0)
  if (!Number.isSafeInteger(userId) || userId <= 0) {
    setResponseStatus(event, 401)
    return { success: false, error: 'Autenticazione richiesta.', data: [] }
  }

  try {
    const db = await getDb()
    if (!db) {
      setResponseStatus(event, 503)
      return { success: false, data: [] }
    }

    const history = await db.select()
      .from(xpTransactions)
      .where(eq(xpTransactions.userId, userId))
      .orderBy(desc(xpTransactions.id))
      .limit(20)

    return {
      success: true,
      data: history || []
    }
  } catch (error: any) {
    console.warn('❌ Errore lettura storico XP, fallback vuoto:', error)
    return { success: false, data: [] }
  }
})
