// server/api/user/licenses.get.ts
import { defineEventHandler, setResponseHeaders, setResponseStatus } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { extractDkpUserFromEvent } from '~~/server/utils/session'

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

export default defineEventHandler(async (event) => {
  setResponseHeaders(event, {
    'X-Cloud-Region': 'europe-west4',
    'Cache-Control': 'no-cache, no-store, must-revalidate'
  })

  const sessionUser = extractDkpUserFromEvent(event)
  const userId = Number(sessionUser?.id || 0)
  if (!Number.isSafeInteger(userId) || userId <= 0) {
    setResponseStatus(event, 401)
    return {
      success: false,
      message: 'Autenticazione richiesta.',
      data: []
    }
  }

  const db = await getDb()
  if (!db) {
    return {
      success: true,
      data: []
    }
  }

  try {
    const userRes = await db.execute(sql`
      SELECT email
      FROM users
      WHERE id = ${userId}
      LIMIT 1;
    `)
    const safeEmail = String(extractRows(userRes)[0]?.email || '').trim()

    const licRes = await db.execute(sql`
      SELECT
        id,
        product_id AS "productId",
        product_name AS product,
        license_key AS key,
        status,
        expires_at AS expires,
        created_at AS "createdAt"
      FROM licenses
      WHERE user_id = ${userId}
         OR (${safeEmail} <> '' AND LOWER(COALESCE(customer_email, '')) = LOWER(${safeEmail}))
      ORDER BY created_at DESC;
    `)

    const formattedData = extractRows(licRes).map((lic: any) => {
      let expiresStr = 'Lifetime'
      let expiresIso: string | null = null
      if (lic.expires) {
        const d = lic.expires instanceof Date ? lic.expires : new Date(lic.expires)
        if (!isNaN(d.getTime())) {
          expiresStr = d.toLocaleDateString('it-IT')
          expiresIso = d.toISOString()
        }
      }

      return {
        id: lic.id,
        productId: lic.productId || null,
        product: lic.product,
        key: lic.key,
        status: lic.status,
        expires: expiresStr,
        expiresAt: expiresIso
      }
    })

    return {
      success: true,
      data: formattedData
    }
  } catch (error: any) {
    console.error('[API /api/user/licenses] Errore recupero licenze utente:', error?.message || error)
    return {
      success: true,
      data: []
    }
  }
})