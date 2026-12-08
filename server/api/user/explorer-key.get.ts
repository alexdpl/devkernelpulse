import { neon } from '@neondatabase/serverless'
import crypto from 'node:crypto'
import { hashDkpApiKey } from '~~/server/utils/verifyDkpApiKey'

export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store, no-cache, must-revalidate')

  const user = await resolveAuthenticatedDkpUser(event)
  if (!user) {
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
      userId: user.id,
      username: user.username,
      apiKey: null,
      reason: 'missing_database_url'
    }
  }

  const sql = neon(String(dbUrl))

  const colRows = await sql.query(
    `SELECT column_name FROM information_schema.columns WHERE table_name = 'api_keys'`
  ).catch(() => [])
  const cols = new Set(colRows.map((r: any) => String(r.column_name)))

  const plainKey = `dkp_live_${crypto.randomBytes(20).toString('hex')}`
  const keyHash = hashDkpApiKey(plainKey)
  const keyPrefix = plainKey.slice(0, 14)
  const labelValue = 'Nexus API Explorer (Auto)'

  if (cols.size > 0 && cols.has('user_id')) {
    const labelCol = cols.has('name') ? 'name' : (cols.has('label') ? 'label' : null)
    const hashCol = cols.has('key_hash') ? 'key_hash' : (cols.has('token_hash') ? 'token_hash' : null)
    const prefixCol = cols.has('key_prefix') ? 'key_prefix' : (cols.has('prefix') ? 'prefix' : null)

    if (labelCol) {
      await sql.query(
        `DELETE FROM api_keys WHERE user_id = $1 AND ${labelCol} = $2`,
        [user.id, labelValue]
      ).catch(() => null)
    }

    const insertCols: string[] = ['user_id']
    const insertVals: any[] = [user.id]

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
    if (cols.has('role')) {
      insertCols.push('role')
      insertVals.push('PRO')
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
    ).catch(() => null)
  }

  return {
    authenticated: true,
    userId: user.id,
    username: user.username,
    apiKey: plainKey,
    prefix: keyPrefix
  }
})
