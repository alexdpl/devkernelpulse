import { defineEventHandler, setResponseHeader } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store, no-cache, must-revalidate')
  const db = await getDb()
  if (!db) return { success: true, keys: [] }

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS dkp_api_keys (
      id SERIAL PRIMARY KEY,
      label VARCHAR(160) NOT NULL,
      key_prefix VARCHAR(48) NOT NULL,
      key_hash VARCHAR(128) NOT NULL,
      tier VARCHAR(32) DEFAULT 'PRO',
      rate_limit_rpm INTEGER DEFAULT 120,
      requests_count INTEGER DEFAULT 0,
      is_active BOOLEAN DEFAULT TRUE,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `)

  // Nessun auto-seed di richieste finte su dkp_api_keys

  const rows = await db.execute(sql`
    SELECT
      id,
      label,
      key_prefix AS "keyPrefix",
      tier,
      rate_limit_rpm AS "rateLimitRpm",
      requests_count AS "requestsCount",
      is_active AS "isActive",
      created_at AS "createdAt"
    FROM dkp_api_keys
    ORDER BY id DESC;
  `)

  return { success: true, keys: extractRows(rows) }
})