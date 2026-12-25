// server/api/bounties/claim.post.ts
import { defineEventHandler, readBody, createError } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { extractDkpUserFromEvent } from '~~/server/utils/session'

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

function sanitizeGithubIssueUrl(raw: unknown): string {
  const val = String(raw || '').trim()
  if (!val) return ''
  try {
    const parsed = new URL(val)
    if (parsed.protocol === 'https:' && (parsed.hostname === 'github.com' || parsed.hostname.endsWith('.github.com'))) {
      return parsed.toString().slice(0, 500)
    }
  } catch {
    return ''
  }
  return ''
}

function safeGetDb() {
  try {
    return getDb() || null
  } catch {
    return null
  }
}

export default defineEventHandler(async (event) => {
  const sessionUser = extractDkpUserFromEvent(event)
  const userId = Number(sessionUser?.id || 0)
  if (!Number.isSafeInteger(userId) || userId <= 0) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Effettua il login per prendere in carico una bounty.'
    })
  }

  const db = safeGetDb()
  if (!db) {
    throw createError({
      statusCode: 500,
      statusMessage: 'Database Neon non disponibile.'
    })
  }

  const body = (await readBody(event).catch(() => ({}))) || {}
  const bountyId = String(body?.bountyId || '').trim().slice(0, 128)
  if (!bountyId || !/^[a-zA-Z0-9._:-]+$/.test(bountyId)) {
    throw createError({
      statusCode: 400,
      statusMessage: 'ID bounty mancante o non valido.'
    })
  }

  // Non accettiamo importi/reward dal client
  const title = String(body?.title || '').trim().slice(0, 255)
  const repoName = String(body?.repoName || '').trim().slice(0, 160)
  const issueUrl = sanitizeGithubIssueUrl(body?.url)
  const username = String((sessionUser as any)?.username || ('user-' + userId)).trim().slice(0, 120)

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS dkp_bounty_claims (
      id SERIAL PRIMARY KEY,
      bounty_id VARCHAR(128) NOT NULL,
      user_id INTEGER NOT NULL,
      username VARCHAR(120) NOT NULL DEFAULT '',
      repo_name VARCHAR(160) NOT NULL DEFAULT '',
      title VARCHAR(255) NOT NULL DEFAULT '',
      issue_url TEXT NOT NULL DEFAULT '',
      status VARCHAR(32) NOT NULL DEFAULT 'CLAIMED',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (bounty_id, user_id)
    );
  `)

  const dkpMatch = /^dkp-(\d+)$/.exec(bountyId)
  let claimedDkpId: number | null = null

  if (dkpMatch) {
    const numericId = Number(dkpMatch[1])
    const existingRes = await db.execute(sql`
      SELECT id, status FROM dkp_bounties WHERE id = ${numericId} LIMIT 1;
    `)
    const existingRow = extractRows(existingRes)[0]
    if (!existingRow) {
      throw createError({ statusCode: 404, statusMessage: 'Bounty DKP non trovata.' })
    }
    const updRes = await db.execute(sql`
      UPDATE dkp_bounties
      SET status = 'CLAIMED', claimed_by = ${username}
      WHERE id = ${numericId} AND status = 'OPEN'
      RETURNING id;
    `)
    if (!extractRows(updRes)[0]) {
      throw createError({ statusCode: 409, statusMessage: 'Questa bounty DKP non e piu disponibile.' })
    }
    claimedDkpId = numericId
  }

  let insertRes: any
  try {
    insertRes = await db.execute(sql`
      INSERT INTO dkp_bounty_claims (bounty_id, user_id, username, repo_name, title, issue_url, status)
      VALUES (${bountyId}, ${userId}, ${username}, ${repoName}, ${title}, ${issueUrl}, 'CLAIMED')
      ON CONFLICT (bounty_id, user_id) DO NOTHING
      RETURNING
        id,
        bounty_id AS "bountyId",
        repo_name AS "repoName",
        title,
        issue_url AS "issueUrl",
        status,
        created_at AS "createdAt";
    `)
  } catch (err) {
    if (claimedDkpId !== null) {
      await db.execute(sql`
        UPDATE dkp_bounties SET status = 'OPEN', claimed_by = '' WHERE id = ${claimedDkpId};
      `).catch(() => null)
    }
    throw err
  }

  const claimRow = extractRows(insertRes)[0]
  if (!claimRow) {
    if (claimedDkpId !== null) {
      await db.execute(sql`
        UPDATE dkp_bounties SET status = 'OPEN', claimed_by = '' WHERE id = ${claimedDkpId};
      `).catch(() => null)
    }
    throw createError({
      statusCode: 409,
      statusMessage: 'Hai gia preso in carico questa bounty.'
    })
  }

  return {
    success: true,
    claim: claimRow,
    message: 'Bounty presa in carico. Invia la PR su GitHub per richiedere la verifica.'
  }
})
