// server/api/user/explorer-key.get.ts
import { neon } from '@neondatabase/serverless'
import crypto from 'node:crypto'
import { defineEventHandler, setHeader } from 'h3'
import { hashDkpApiKey } from '~~/server/utils/verifyDkpApiKey'
import { isServerSuperAdmin } from '~~/server/utils/rbac'

export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store, no-cache, must-revalidate')

  const user = await resolveAuthenticatedDkpUser(event)
  const userId = Number(user?.id)
  if (!user || !Number.isSafeInteger(userId) || userId <= 0) {
    return {
      authenticated: false,
      apiKey: null,
      reason: 'unauthenticated_session'
    }
  }

  const dbUrl = process.env.DATABASE_URL || useRuntimeConfig()?.databaseUrl || ''
  if (!dbUrl) {
    return {
      authenticated: true,
      userId,
      username: user.username,
      apiKey: null,
      reason: 'missing_database_url'
    }
  }

  const sql = neon(String(dbUrl))

  // 1. Verifica utente e tier reale su Neon DB (fail-closed a FREE, anti-privilege escalation)
  const userRows = await sql.query(
    'SELECT id, username, email, role FROM users WHERE id = $1 LIMIT 1',
    [userId]
  ).catch(() => [])
  const dbUser = Array.isArray(userRows) ? userRows[0] : null
  if (!dbUser?.id) {
    return {
      authenticated: false,
      apiKey: null,
      reason: 'user_not_found'
    }
  }

  let safeRole = 'FREE'
  if (isServerSuperAdmin({ role: dbUser.role, username: dbUser.username })) {
    // Admin mantiene PRO nell'Explorer senza esporre una chiave ADMIN nel browser
    safeRole = 'PRO'
  } else {
    const safeEmail = String(dbUser.email || '').trim()
    const licRows = await sql.query(
      `SELECT LOWER(COALESCE(product_id, '')) AS "productId"
       FROM licenses
       WHERE (user_id = $1 OR ($2 <> '' AND LOWER(COALESCE(customer_email, '')) = LOWER($2)))
         AND LOWER(COALESCE(status, '')) = 'active'
         AND (expires_at IS NULL OR expires_at > NOW())
       LIMIT 20`,
      [userId, safeEmail]
    ).catch(() => [])
    const rows = Array.isArray(licRows) ? licRows : []
    const hasEnterprise = rows.some((r: any) => String(r?.productId || '').includes('enterprise'))
    const hasPro = rows.some((r: any) => {
      const pid = String(r?.productId || '')
      return pid === 'pro' || pid.includes('-pro') || pid.includes('_pro') || (pid.includes('sentinel') && pid.includes('pro'))
    })
    if (hasEnterprise) {
      safeRole = 'ENTERPRISE'
    } else if (hasPro) {
      safeRole = 'PRO'
    }
  }

  const colRows = await sql.query(
    `SELECT column_name FROM information_schema.columns WHERE table_name = 'api_keys'`
  ).catch(() => [])
  const cols = new Set((Array.isArray(colRows) ? colRows : []).map((r: any) => String(r.column_name)))

  const plainKey = `dkp_live_${crypto.randomBytes(32).toString('hex')}`
  const keyHash = hashDkpApiKey(plainKey)
  const keyPrefix = plainKey.slice(0, 16)
  const keyMasked = `${plainKey.slice(0, 12)}...${plainKey.slice(-4)}`
  const labelValue = 'Nexus API Explorer (Auto)'

  let insertFailed = false

  if (cols.size > 0 && cols.has('user_id')) {
    const labelCol = cols.has('name') ? 'name' : (cols.has('label') ? 'label' : null)
    const hashCol = cols.has('key_hash') ? 'key_hash' : (cols.has('token_hash') ? 'token_hash' : null)
    const prefixCol = cols.has('key_prefix') ? 'key_prefix' : (cols.has('prefix') ? 'prefix' : null)
    const hasUsageCol = cols.has('usage_count')

    // Preserva usage_count e last_used_at nel mese UTC corrente (impedisce azzeramenti gratuiti e rispetta il reset mensile)
    const hasLastUsedCol = cols.has('last_used_at')
    let preservedUsage = 0
    let preservedLastUsedAt: string | null = null
    if (labelCol) {
      const returningCols: string[] = []
      if (hasUsageCol) returningCols.push('COALESCE(usage_count, 0)::int AS usage_count')
      if (hasLastUsedCol) returningCols.push('last_used_at')
      const deleteQuery = returningCols.length > 0
        ? `DELETE FROM api_keys WHERE user_id = $1 AND ${labelCol} = $2 RETURNING ${returningCols.join(', ')}`
        : `DELETE FROM api_keys WHERE user_id = $1 AND ${labelCol} = $2`
      const deletedRows = await sql.query(deleteQuery, [userId, labelValue]).catch(() => [])
      if (Array.isArray(deletedRows)) {
        const now = new Date()
        const currentMonthKey = `${now.getUTCFullYear()}-${now.getUTCMonth()}`
        let latestMs = 0
        for (const r of deletedRows) {
          const dt = hasLastUsedCol && r?.last_used_at ? new Date(r.last_used_at) : null
          const isValidDt = dt !== null && !Number.isNaN(dt.getTime())
          const rowMonthKey = dt && isValidDt ? `${dt.getUTCFullYear()}-${dt.getUTCMonth()}` : null
          const countsThisMonth = !hasLastUsedCol || !isValidDt || rowMonthKey === currentMonthKey
          if (hasUsageCol && countsThisMonth) {
            preservedUsage += Math.max(0, Number(r?.usage_count || 0))
          }
          if (dt && isValidDt && rowMonthKey === currentMonthKey && dt.getTime() > latestMs) {
            latestMs = dt.getTime()
            preservedLastUsedAt = dt.toISOString()
          }
        }
      }
    }

    const insertCols: string[] = ['user_id']
    const insertVals: any[] = [userId]

    if (labelCol) {
      insertCols.push(labelCol)
      insertVals.push(labelValue)
    }
    if (hashCol) {
      insertCols.push(hashCol)
      insertVals.push(keyHash)
    }
    if (prefixCol) {
      insertCols.push(prefixCol)
      insertVals.push(keyPrefix)
    }
    if (cols.has('key_masked')) {
      insertCols.push('key_masked')
      insertVals.push(keyMasked)
    }
    if (cols.has('role')) {
      insertCols.push('role')
      insertVals.push(safeRole)
    }
    if (hasUsageCol) {
      insertCols.push('usage_count')
      insertVals.push(preservedUsage)
    }
    if (hasLastUsedCol && preservedLastUsedAt) {
      insertCols.push('last_used_at')
      insertVals.push(preservedLastUsedAt)
    }
    if (cols.has('status')) {
      insertCols.push('status')
      insertVals.push('ACTIVE')
    }
    if (cols.has('is_active')) {
      insertCols.push('is_active')
      insertVals.push(true)
    }
    if (cols.has('created_at')) {
      insertCols.push('created_at')
      insertVals.push(new Date().toISOString())
    }

    const placeholders = insertVals.map((_, idx) => `$${idx + 1}`).join(', ')
    await sql.query(
      `INSERT INTO api_keys (${insertCols.join(', ')}) VALUES (${placeholders})`,
      insertVals
    ).catch(() => {
      insertFailed = true
      return null
    })
  }

  if (insertFailed) {
    return {
      authenticated: true,
      userId,
      username: dbUser.username || user.username,
      tier: safeRole,
      apiKey: null,
      reason: 'key_persist_failed'
    }
  }

  return {
    authenticated: true,
    userId,
    username: dbUser.username || user.username,
    tier: safeRole,
    apiKey: plainKey,
    prefix: keyPrefix
  }
})