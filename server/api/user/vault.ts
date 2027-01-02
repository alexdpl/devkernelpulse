// server/api/user/vault.ts
import { createHash } from 'node:crypto'
import { defineEventHandler, getMethod, readBody, getQuery, createError, setResponseHeaders } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { extractDkpUserFromEvent } from '~~/server/utils/session'
import { isServerSuperAdmin } from '~~/server/utils/rbac'

const MAX_INT32 = 2147483647
const MAX_VAULT_TITLE_LEN = 200
const MAX_VAULT_CODE_LEN = 100000
const MAX_VAULT_XP_PER_24H = 5
const SAFE_TOOL_TYPE_RE = /^[a-z0-9][a-z0-9_-]{0,47}$/i
const ALLOWED_SAST_STATUS = new Set(['PASSED', 'WARNING', 'FAILED', 'UNVERIFIED'])

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

function parsePositiveInt32(raw: unknown): number | null {
  if (raw === undefined || raw === null) return null
  const str = String(raw).trim()
  if (!/^\d+$/.test(str)) return null
  const n = Number(str)
  if (!Number.isSafeInteger(n) || n <= 0 || n > MAX_INT32) return null
  return n
}

function resolveVaultActor(event: any) {
  const sessionUser = event.context.user || extractDkpUserFromEvent(event)
  const apiKeyCtx = event.context.apiKey
  const sessionUserId = parsePositiveInt32(sessionUser?.id)
  const apiKeyUserId = parsePositiveInt32(apiKeyCtx?.userId)
  const isAuthenticated = Boolean(sessionUserId || apiKeyCtx || event.context.isAdmin === true)
  const isAdmin =
    isServerSuperAdmin(sessionUser) ||
    event.context.isAdmin === true ||
    String(apiKeyCtx?.role || '').toUpperCase() === 'ADMIN'

  const actorUserId = sessionUserId ?? apiKeyUserId
  return { isAuthenticated, isAdmin, actorUserId, sessionUser, apiKeyCtx }
}

function resolveTargetUserId(rawUserId: unknown, actor: ReturnType<typeof resolveVaultActor>): number {
  if (!actor.isAuthenticated) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Autenticazione richiesta (sessione o API Key dkp_live_...).'
    })
  }

  const hasExplicitTarget = rawUserId !== undefined && rawUserId !== null && String(rawUserId).trim() !== ''
  let explicitUserId: number | null = null
  if (hasExplicitTarget) {
    explicitUserId = parsePositiveInt32(rawUserId)
    if (!explicitUserId) {
      throw createError({
        statusCode: 400,
        statusMessage: 'userId deve essere un intero positivo valido.'
      })
    }
  }

  if (actor.isAdmin) {
    const adminTarget = explicitUserId ?? actor.actorUserId
    if (!adminTarget) {
      throw createError({
        statusCode: 400,
        statusMessage: 'userId obbligatorio per richieste admin di sistema.'
      })
    }
    return adminTarget
  }

  if (!actor.actorUserId) {
    throw createError({
      statusCode: 403,
      statusMessage: 'Credenziale non associata a un account utente valido.'
    })
  }

  if (explicitUserId !== null && explicitUserId !== actor.actorUserId) {
    throw createError({
      statusCode: 403,
      statusMessage: 'Accesso negato ai certificati Vault di un altro utente.'
    })
  }

  return actor.actorUserId
}

export default defineEventHandler(async (event) => {
  setResponseHeaders(event, {
    'X-Cloud-Region': 'europe-west4',
    'Cache-Control': 'no-cache, no-store, must-revalidate'
  })

  const method = getMethod(event)
  if (method !== 'GET' && method !== 'POST') {
    throw createError({
      statusCode: 405,
      statusMessage: `Metodo HTTP ${method} non supportato su questa rotta.`
    })
  }

  const actor = resolveVaultActor(event)
  if (!actor.isAuthenticated) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Autenticazione richiesta (sessione o API Key dkp_live_...).'
    })
  }

  const db = await getDb()
  if (!db) {
    throw createError({ statusCode: 503, statusMessage: 'Database Neon temporaneamente non disponibile.' })
  }

  if (method === 'GET') {
    const query = getQuery(event)
    const targetUserId = resolveTargetUserId(query.userId, actor)

    try {
      const result: any = await db.execute(sql`
        SELECT
          id,
          user_id AS "userId",
          tool_type AS "toolType",
          title,
          hash,
          metadata,
          created_at AS "createdAt"
        FROM vault_certs
        WHERE user_id = ${targetUserId}
        ORDER BY created_at DESC
      `)

      return {
        success: true,
        data: extractRows(result)
      }
    } catch (err: any) {
      console.error('[VAULT GET ERROR]:', err?.message || err)
      throw createError({
        statusCode: err?.statusCode || 500,
        statusMessage: err?.statusMessage || 'Errore durante la lettura dei certificati Vault.'
      })
    }
  }

  try {
    const body = (await readBody(event).catch(() => ({}))) || {}
    const { userId, title, code, sastStatus, toolType } = body

    const targetUserId = resolveTargetUserId(userId, actor)

    if (typeof title !== 'string' || typeof code !== 'string') {
      throw createError({ statusCode: 400, statusMessage: 'Titolo e codice sorgente devono essere stringhe valide.' })
    }

    const cleanTitle = title.trim()
    const cleanCode = code.trim()
    if (!cleanTitle || !cleanCode) {
      throw createError({ statusCode: 400, statusMessage: 'Titolo e codice sorgente obbligatori.' })
    }
    if (cleanTitle.length > MAX_VAULT_TITLE_LEN) {
      throw createError({ statusCode: 400, statusMessage: `Titolo troppo lungo (max ${MAX_VAULT_TITLE_LEN} caratteri).` })
    }
    if (cleanCode.length > MAX_VAULT_CODE_LEN) {
      throw createError({ statusCode: 400, statusMessage: `Codice troppo lungo (max ${MAX_VAULT_CODE_LEN} caratteri).` })
    }

    const rawToolType = typeof toolType === 'string' ? toolType.trim() : ''
    const safeToolType = rawToolType && SAFE_TOOL_TYPE_RE.test(rawToolType) ? rawToolType : 'proof-of-code'

    const rawSastStatus = typeof sastStatus === 'string' ? sastStatus.trim().toUpperCase() : ''
    const normalizedSastStatus = ALLOWED_SAST_STATUS.has(rawSastStatus) ? rawSastStatus : 'UNVERIFIED'

    const sha256 = createHash('sha256').update(cleanCode).digest('hex')

    const existingRes: any = await db.execute(sql`
      SELECT
        id,
        user_id AS "userId",
        tool_type AS "toolType",
        title,
        hash,
        metadata,
        created_at AS "createdAt"
      FROM vault_certs
      WHERE user_id = ${targetUserId} AND hash = ${sha256}
      ORDER BY created_at DESC
      LIMIT 1
    `)
    const existingCert = extractRows(existingRes)[0]
    if (existingCert) {
      return {
        success: true,
        alreadyNotarized: true,
        xpAwarded: 0,
        data: existingCert,
        message: 'Codice già notarizzato nel tuo Vault (nessun XP aggiuntivo).'
      }
    }

    let xpEligible = false
    try {
      const cntRes: any = await db.execute(sql`
        SELECT COUNT(*)::int AS cnt
        FROM vault_certs
        WHERE user_id = ${targetUserId}
          AND created_at >= NOW() - INTERVAL '24 hours'
      `)
      const recentCount = Number(extractRows(cntRes)[0]?.cnt ?? MAX_VAULT_XP_PER_24H)
      xpEligible = recentCount < MAX_VAULT_XP_PER_24H
    } catch (cntErr: any) {
      console.warn('[VAULT XP CAP CHECK WARNING]:', cntErr?.message || cntErr)
      xpEligible = false
    }

    const metadataPayload = JSON.stringify({
      sastStatus: normalizedSastStatus,
      sastVerification: 'client_declared',
      snippet: cleanCode.substring(0, 120),
      codeLength: cleanCode.length,
      engineVersion: 'DKP-Vault-v2.8.0-PURE-SQL-NEXT'
    })

    const insertRes: any = await db.execute(sql`
      INSERT INTO vault_certs (user_id, tool_type, title, hash, metadata)
      VALUES (
        ${targetUserId},
        ${safeToolType},
        ${cleanTitle},
        ${sha256},
        ${metadataPayload}::jsonb
      )
      RETURNING
        id,
        user_id AS "userId",
        tool_type AS "toolType",
        title,
        hash,
        metadata,
        created_at AS "createdAt"
    `)
    const newCert = extractRows(insertRes)[0]

    let xpAwarded = 0
    if (xpEligible) {
      try {
        await db.execute(sql`
          UPDATE users
          SET xp = COALESCE(xp, 0) + 100,
              level = FLOOR((COALESCE(xp, 0) + 100) / 100) + 1
          WHERE id = ${targetUserId}
        `)
        await db.execute(sql`
          INSERT INTO xp_transactions (user_id, action, points)
          VALUES (
            ${targetUserId},
            ${'Vault Notarization: ' + cleanTitle.substring(0, 40)},
            100
          )
        `)
        xpAwarded = 100
      } catch (xpErr: any) {
        console.warn('[VAULT XP LOG WARNING]:', xpErr?.message || xpErr)
      }
    }

    return {
      success: true,
      alreadyNotarized: false,
      xpAwarded,
      data: newCert,
      message: xpAwarded > 0
        ? 'Codice notarizzato nel Vault con Hash SHA-256 e +100 XP accreditati!'
        : !xpEligible
          ? 'Codice notarizzato nel Vault con Hash SHA-256 (limite XP giornaliero raggiunto).'
          : 'Codice notarizzato nel Vault con Hash SHA-256 (accredito XP temporaneamente non disponibile).'
    }
  } catch (err: any) {
    console.error('[VAULT POST ERROR]:', err?.message || err)
    throw createError({
      statusCode: err?.statusCode || 500,
      statusMessage: err?.statusMessage || 'Errore durante la notarizzazione nel Vault.'
    })
  }
})
