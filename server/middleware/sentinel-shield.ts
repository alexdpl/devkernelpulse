// server/middleware/sentinel-shield.ts
import { defineEventHandler, getRequestURL, getMethod, readBody, createError } from 'h3'
import { getTrustedClientIp } from '~~/server/utils/clientIp'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { inspectPayloadWithSentinelShield } from '~~/server/utils/sentinelPromptShield'

let sentinelSecSchemaReady = false

const PROTECTED_PREFIXES = [
  '/api/tools/openui-studio',
  '/api/tools/ai-repo-scanner',
  '/api/tools/ai-scanner',
  '/api/ai/'
]

export default defineEventHandler(async (event) => {
  const method = getMethod(event)
  if (method !== 'POST' && method !== 'PUT' && method !== 'PATCH') return

  let decodedPath = String(getRequestURL(event).pathname || '/')
  try { decodedPath = decodeURIComponent(decodedPath) } catch {}
  const collapsedPath = decodedPath.replace(/\\+/g, '/').replace(/\/+/g, '/')
  const pathname = new URL(collapsedPath, 'http://localhost').pathname.toLowerCase()
  const isProtected = PROTECTED_PREFIXES.some((prefix) => pathname.startsWith(prefix))
  if (!isProtected) return

  const body = await readBody(event).catch(() => null)
  if (!body || typeof body !== 'object') return

  const serialized = JSON.stringify(body)
  const verdict = inspectPayloadWithSentinelShield(serialized)

  if (!verdict.blocked) return

  try {
    const db = await getDb()
    if (db) {
      const clientIp = getTrustedClientIp(event)
      if (!sentinelSecSchemaReady) {
        let ddlOk = true
        await db.execute(sql`
          CREATE TABLE IF NOT EXISTS sentinel_security_logs (
            id SERIAL PRIMARY KEY,
            threat_id VARCHAR(32) NOT NULL,
            endpoint VARCHAR(255) NOT NULL,
            client_ip VARCHAR(128),
            risk_score INT NOT NULL,
            reasons TEXT,
            obfuscation_flags TEXT,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          );
        `).catch(() => { ddlOk = false })
        if (ddlOk) sentinelSecSchemaReady = true
      }

      await db.execute(sql`
        INSERT INTO sentinel_security_logs (
          threat_id, endpoint, client_ip, risk_score, reasons, obfuscation_flags
        )
        VALUES (
          ${verdict.threatId},
          ${pathname},
          ${clientIp},
          ${verdict.riskScore},
          ${verdict.reasons.join(' | ')},
          ${verdict.obfuscationFlags.join(', ')}
        );
      `).catch(() => null)
    }
  } catch {}

  throw createError({
    statusCode: 403,
    statusMessage: 'Forbidden',
    message: `Pulse Sentinel AI Shield [${verdict.threatId}]: richiesta bloccata (${verdict.reasons[0] || 'tentativo di prompt injection / offuscamento'}).`
  })
})