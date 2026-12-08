import { defineEventHandler, readBody, getRequestHeaders } from 'h3'
import { getDb } from '~~/server/utils/db'
import { verifyDkpApiKey } from '~~/server/utils/verifyDkpApiKey'

export default defineEventHandler(async (event) => {
  const body = await readBody(event).catch(() => ({}))
  const headers = getRequestHeaders(event)

  let candidate = String(body?.apiKey || headers['x-api-key'] || '').trim()
  if (!candidate && headers.authorization) {
    const parts = String(headers.authorization).split(' ')
    if (parts.length === 2 && parts[0].toLowerCase() === 'bearer') {
      candidate = parts[1].trim()
    }
  }

  if (!candidate) {
    return { valid: false, error: 'Nessuna API Key fornita.' }
  }

  const db = await getDb()
  if (!db) {
    return { valid: false, error: 'Database Gateway non raggiungibile.' }
  }

  const verified = await verifyDkpApiKey(db, candidate, false)
  if (!verified) {
    return { valid: false, error: 'API Key non valida, scaduta o revocata.' }
  }

  return {
    valid: true,
    key: {
      id: verified.id,
      name: verified.name,
      tier: verified.role,
      source: verified.source,
      rateLimitRpm: verified.rateLimitRpm || 120,
      usageCount: verified.usageCount
    }
  }
})
