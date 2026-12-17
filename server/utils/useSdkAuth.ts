// server/utils/useSdkAuth.ts
import { H3Event, getHeader, createError } from 'h3'
import { getDb } from '~~/server/utils/db'
import { verifyDkpApiKey } from '~~/server/utils/verifyDkpApiKey'

export async function validateSdkKey(event: H3Event) {
  const authHeader = String(getHeader(event, 'authorization') || '').trim()
  const match = authHeader.match(/^Bearer\s+(dkp_live_\S+)$/i)

  if (!match?.[1]) {
    throw createError({
      statusCode: 401,
      statusMessage: '[DKP SDK Auth] Header Authorization: Bearer dkp_live_... mancante o non valido.'
    })
  }

  const db = await getDb()
  if (!db) {
    throw createError({
      statusCode: 503,
      statusMessage: '[DKP SDK Auth] Servizio verifica API Key temporaneamente non disponibile.'
    })
  }

  const verified = await verifyDkpApiKey(db, match[1].trim(), true)
  if (!verified) {
    throw createError({
      statusCode: 403,
      statusMessage: '[DKP SDK Auth] API Key non trovata o revocata.'
    })
  }

  return verified
}