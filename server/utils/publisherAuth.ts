// server/utils/publisherAuth.ts
import crypto from 'node:crypto'
import { createError, getHeader, type H3Event } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from './db'

export type PublisherScope = 'blog:write' | 'blog:comment' | 'node:write' | 'node:comment'

export interface PublisherContext {
  tokenId: number
  userId: number
  username: string
  role: string
  label: string
  scopes: string[]
  dailyLimit: number
  usedToday: number
}

const TOKEN_FORMAT_RX = /^dkp_pub_[a-f0-9]{64}$/i
let publisherSchemaReady = false

export function extractSqlRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

export function hashPublisherToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken.trim(), 'utf8').digest('hex')
}

function safeHexEqual(a: string, b: string): boolean {
  if (!a || !b) return false
  const bufA = Buffer.from(a.toLowerCase(), 'utf8')
  const bufB = Buffer.from(b.toLowerCase(), 'utf8')
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

export async function ensurePublisherSchema(db: any): Promise<void> {
  if (publisherSchemaReady) return
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS publisher_tokens (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      label VARCHAR(120) NOT NULL DEFAULT 'Cue Publisher',
      token_prefix VARCHAR(24) NOT NULL,
      token_hash VARCHAR(64) NOT NULL UNIQUE,
      scopes JSONB NOT NULL DEFAULT '["blog:write","blog:comment","node:write","node:comment"]'::jsonb,
      daily_limit INTEGER NOT NULL DEFAULT 30,
      status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
      last_used_at TIMESTAMPTZ NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      revoked_at TIMESTAMPTZ NULL
    );
  `)
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS publisher_audit_logs (
      id SERIAL PRIMARY KEY,
      token_id INTEGER NOT NULL REFERENCES publisher_tokens(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      action VARCHAR(40) NOT NULL,
      target_type VARCHAR(40) NOT NULL,
      target_id VARCHAR(128) NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `)
  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS idx_pub_audit_token_created
    ON publisher_audit_logs (token_id, created_at DESC);
  `)
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS publisher_daily_usage (
      token_id INTEGER NOT NULL REFERENCES publisher_tokens(id) ON DELETE CASCADE,
      usage_date_utc DATE NOT NULL,
      used_count INTEGER NOT NULL DEFAULT 0,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (token_id, usage_date_utc)
    );
  `)
  publisherSchemaReady = true
}

export async function countPublisherActionsToday(db: any, tokenId: number): Promise<number> {
  const res = await db.execute(sql`
    SELECT COALESCE(
      (
        SELECT used_count::int
        FROM publisher_daily_usage
        WHERE token_id = ${tokenId}
          AND usage_date_utc = (NOW() AT TIME ZONE 'UTC')::date
      ),
      (
        SELECT COUNT(*)::int
        FROM publisher_audit_logs
        WHERE token_id = ${tokenId}
          AND created_at >= date_trunc('day', NOW() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
      ),
      0
    )::int AS cnt;
  `)
  return Number(extractSqlRows(res)[0]?.cnt || 0)
}

export async function consumePublisherQuotaAtomic(db: any, ctx: PublisherContext): Promise<number> {
  const res = await db.execute(sql`
    WITH seed AS (
      SELECT COUNT(*)::int AS cnt
      FROM publisher_audit_logs
      WHERE token_id = ${ctx.tokenId}
        AND created_at >= date_trunc('day', NOW() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
    )
    INSERT INTO publisher_daily_usage (token_id, usage_date_utc, used_count, updated_at)
    SELECT ${ctx.tokenId}, (NOW() AT TIME ZONE 'UTC')::date, seed.cnt + 1, NOW()
    FROM seed
    WHERE seed.cnt < ${ctx.dailyLimit}
    ON CONFLICT (token_id, usage_date_utc)
    DO UPDATE SET
      used_count = publisher_daily_usage.used_count + 1,
      updated_at = NOW()
    WHERE publisher_daily_usage.used_count < ${ctx.dailyLimit}
    RETURNING used_count::int AS cnt;
  `)
  const row = extractSqlRows(res)[0]
  if (!row) {
    throw createError({
      statusCode: 429,
      statusMessage: `Limite giornaliero publisher raggiunto (${ctx.dailyLimit}/${ctx.dailyLimit} operazioni UTC).`
    })
  }
  ctx.usedToday = Number(row.cnt)
  return ctx.usedToday
}

export async function refundPublisherQuota(db: any, ctx: PublisherContext): Promise<void> {
  await db.execute(sql`
    UPDATE publisher_daily_usage
    SET used_count = GREATEST(0, used_count - 1),
        updated_at = NOW()
    WHERE token_id = ${ctx.tokenId}
      AND usage_date_utc = (NOW() AT TIME ZONE 'UTC')::date;
  `).catch(() => null)
}

export async function logPublisherAction(
  db: any,
  ctx: PublisherContext,
  action: string,
  targetType: string,
  targetId: string | number
): Promise<void> {
  await db.execute(sql`
    INSERT INTO publisher_audit_logs (token_id, user_id, action, target_type, target_id)
    VALUES (${ctx.tokenId}, ${ctx.userId}, ${action}, ${targetType}, ${String(targetId)});
  `)
}

export function assertPublisherQuota(ctx: PublisherContext): void {
  if (ctx.usedToday >= ctx.dailyLimit) {
    throw createError({
      statusCode: 429,
      statusMessage: `Limite giornaliero publisher raggiunto (${ctx.usedToday}/${ctx.dailyLimit} operazioni UTC).`
    })
  }
}

export function slugifyText(input: string): string {
  return String(input || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .replace(/[\s\W_]+/g, '-')
    .replace(/[^a-z0-9-]+/g, '')
    .replace(/^-+|-+$/g, '')
}

export function normalizeTagsList(raw: unknown, maxCount = 12): string[] {
  let list: string[] = []
  if (Array.isArray(raw)) {
    list = raw.map((t) => String(t).trim().replace(/^#+/, ''))
  } else if (typeof raw === 'string') {
    list = raw.split(/[,;]+/).map((t) => t.trim().replace(/^#+/, ''))
  }
  return Array.from(new Set(list.filter(Boolean).map((t) => t.slice(0, 48)))).slice(0, maxCount)
}

export async function requirePublisherAuth(
  event: H3Event,
  requiredScope?: PublisherScope
): Promise<{ db: any; ctx: PublisherContext }> {
  const rawHeader = getHeader(event, 'x-publisher-token') || ''
  const rawToken = String(Array.isArray(rawHeader) ? rawHeader[0] : rawHeader).trim()

  if (!TOKEN_FORMAT_RX.test(rawToken)) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Header X-Publisher-Token mancante o formato non valido.'
    })
  }

  const db = await getDb()
  if (!db) {
    throw createError({ statusCode: 503, statusMessage: 'Database non disponibile.' })
  }

  await ensurePublisherSchema(db)

  const computedHash = hashPublisherToken(rawToken)
  const res = await db.execute(sql`
    SELECT
      pt.id AS "tokenId",
      pt.user_id AS "userId",
      pt.label,
      pt.token_hash AS "tokenHash",
      pt.scopes,
      pt.daily_limit AS "dailyLimit",
      pt.status AS "tokenStatus",
      pt.revoked_at AS "revokedAt",
      u.username,
      u.role,
      u.banned_until AS "bannedUntil"
    FROM publisher_tokens pt
    INNER JOIN users u ON u.id = pt.user_id
    WHERE pt.token_hash = ${computedHash}
    LIMIT 1;
  `)

  const row = extractSqlRows(res)[0]
  if (!row?.tokenId || !safeHexEqual(String(row.tokenHash || ''), computedHash)) {
    throw createError({ statusCode: 401, statusMessage: 'Publisher token non valido.' })
  }
  if (String(row.tokenStatus || '').toUpperCase() !== 'ACTIVE' || row.revokedAt) {
    throw createError({ statusCode: 401, statusMessage: 'Publisher token revocato o disattivato.' })
  }
  if (row.bannedUntil && new Date(row.bannedUntil).getTime() > Date.now()) {
    throw createError({ statusCode: 403, statusMessage: 'Account publisher sospeso.' })
  }

  const role = String(row.role || '').trim().toLowerCase()
  if (role !== 'publisher') {
    throw createError({ statusCode: 403, statusMessage: 'Questo token può operare solo su un account con ruolo publisher.' })
  }

  const scopes = Array.isArray(row.scopes)
    ? row.scopes.map((s: any) => String(s).trim())
    : []

  if (requiredScope && !scopes.includes(requiredScope)) {
    throw createError({ statusCode: 403, statusMessage: `Scope mancante: ${requiredScope}.` })
  }

  const usedToday = await countPublisherActionsToday(db, Number(row.tokenId))
  const dailyLimit = Math.max(1, Number(row.dailyLimit || 30))

  db.execute(sql`
    UPDATE publisher_tokens SET last_used_at = NOW() WHERE id = ${Number(row.tokenId)};
  `).catch(() => null)

  return {
    db,
    ctx: {
      tokenId: Number(row.tokenId),
      userId: Number(row.userId),
      username: String(row.username),
      role,
      label: String(row.label || 'Cue Publisher'),
      scopes,
      dailyLimit,
      usedToday
    }
  }
}