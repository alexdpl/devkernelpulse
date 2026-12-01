// server/api/nexus/workspaces.ts
import { defineEventHandler, readBody, setResponseHeader } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { extractDkpUserFromEvent } from '~~/server/utils/session'
import { ensureDkpNexusSchema } from '~~/server/utils/dkpNexus'

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store, no-cache, must-revalidate')

  const db = await getDb()
  const sessionUser = extractDkpUserFromEvent(event)
  const userId = Number(sessionUser?.id || 1)

  if (!db) {
    return { success: true, workspace: null, history: [] }
  }

  await ensureDkpNexusSchema(db)
  const method = event.method.toUpperCase()

  if (method === 'POST' || method === 'PUT') {
    const body = await readBody(event)
    const name = String(body?.name || 'DKP Core Workspace').trim()
    const collectionJson = JSON.stringify(Array.isArray(body?.collection) ? body.collection : [])
    const encryptedEnvJson = String(body?.encryptedEnv || '{}')

    const existing = await db.execute(sql`
      SELECT id FROM nexus_workspaces WHERE user_id = ${userId} ORDER BY id ASC LIMIT 1;
    `)
    const row = extractRows(existing)[0]

    if (row?.id) {
      await db.execute(sql`
        UPDATE nexus_workspaces
        SET name = ${name}, collection_json = ${collectionJson}, encrypted_env_json = ${encryptedEnvJson}, updated_at = NOW()
        WHERE id = ${Number(row.id)};
      `)
    } else {
      await db.execute(sql`
        INSERT INTO nexus_workspaces (user_id, name, collection_json, encrypted_env_json)
        VALUES (${userId}, ${name}, ${collectionJson}, ${encryptedEnvJson});
      `)
    }

    return { success: true, message: 'Workspace sincronizzato su Neon Pure SQL.' }
  }

  const wsRes = await db.execute(sql`
    SELECT id, name, collection_json, encrypted_env_json, updated_at
    FROM nexus_workspaces
    WHERE user_id = ${userId}
    ORDER BY id ASC
    LIMIT 1;
  `)
  const ws = extractRows(wsRes)[0]

  const histRes = await db.execute(sql`
    SELECT
      id,
      method,
      url,
      response_status AS "status",
      latency_ms AS "latencyMs",
      sentinel_score AS "sentinelScore",
      sentinel_blocked AS "sentinelBlocked",
      created_at AS "createdAt"
    FROM nexus_request_history
    WHERE user_id = ${userId}
    ORDER BY id DESC
    LIMIT 25;
  `)

  let parsedCollection: any[] = []
  try {
    if (ws?.collection_json) parsedCollection = JSON.parse(ws.collection_json)
  } catch {}

  return {
    success: true,
    workspace: ws
      ? {
          id: ws.id,
          name: ws.name,
          collection: parsedCollection,
          encryptedEnv: ws.encrypted_env_json || '{}',
          updatedAt: ws.updated_at
        }
      : null,
    history: extractRows(histRes)
  }
})