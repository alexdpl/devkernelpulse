import crypto from 'node:crypto'
import { defineEventHandler, getRequestHeader, readBody } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import * as sessionUtils from '~~/server/utils/session'

export interface ActiveSessionRecord {
  sessionKey: string
  ip: string
  os: string
  device: string
  browser: string
  path: string
  username: string | null
  isAuthenticated: boolean
  lastSeenMs: number
}

const g = globalThis as any
if (!g.__dkpLiveSessions) g.__dkpLiveSessions = new Map<string, ActiveSessionRecord>()
if (!g.__dkpLastSessionDbWrite) g.__dkpLastSessionDbWrite = new Map<string, { at: number; path: string }>()

const globalSessions: Map<string, ActiveSessionRecord> = g.__dkpLiveSessions
const globalDbWriteMap: Map<string, { at: number; path: string }> = g.__dkpLastSessionDbWrite

const BOT_UA_RE = /(bot|crawler|spider|slurp|curl|wget|python|httpx|axios|node-fetch|undici|go-http-client|okhttp|java\/|headless|playwright|puppeteer|phantomjs|gptbot|oai-searchbot|chatgpt-user|claudebot|anthropic-ai|perplexitybot|bytespider|ccbot|ahrefs|semrush|bingbot|googlebot|duckduckbot|yandex|baiduspider|mj12bot|dotbot|petalbot|facebookexternalhit|twitterbot|linkedinbot|slackbot|discordbot|telegrambot|whatsapp|uptime|pingdom|statuscake|lighthouse)/i

const DB_WRITE_MIN_MS = 120_000
const DB_WRITE_PATH_CHANGE_MS = 30_000
const SESSION_TTL_MS = 5 * 60 * 1000
const MAX_MAP_SIZE = 1000

let activeSessionsSchemaReady = false

function parseUserAgent(uaRaw: string) {
  const ua = String(uaRaw || '').trim()
  let os = 'Sconosciuto'
  let device = 'Desktop'
  let browser = 'Browser'

  // Controllo bot prima di Mobile/Tablet per evitare falsi positivi sui crawler mobile
  if (!ua || BOT_UA_RE.test(ua)) {
    return { os: 'Automated', device: 'Bot / CLI', browser: 'Script' }
  }

  if (/Windows NT 10\.0/i.test(ua)) os = 'Windows 10/11'
  else if (/Windows/i.test(ua)) os = 'Windows'
  else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS'
  else if (/Android/i.test(ua)) os = 'Android'
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS'
  else if (/CrOS/i.test(ua)) os = 'ChromeOS'
  else if (/Linux/i.test(ua)) os = 'Linux'

  if (/iPad|Tablet/i.test(ua)) device = 'Tablet'
  else if (/Mobile|iPhone|Android/i.test(ua)) device = 'Mobile'

  if (/Edg\//i.test(ua)) browser = 'Edge'
  else if (/OPR\/|Opera/i.test(ua)) browser = 'Opera'
  else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) browser = 'Chrome'
  else if (/Firefox\//i.test(ua)) browser = 'Firefox'
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = 'Safari'

  return { os, device, browser }
}

function resolveUser(event: any): any | null {
  try {
    if (event.context?.user?.id) return event.context.user
    const fn = (sessionUtils as any).getSessionUser || (sessionUtils as any).getUserFromEvent
    if (typeof fn === 'function') return fn(event)
  } catch {}
  return null
}

function pruneMaps(now: number) {
  for (const [k, v] of globalSessions.entries()) {
    if (now - v.lastSeenMs > SESSION_TTL_MS) globalSessions.delete(k)
  }
  for (const [k, v] of globalDbWriteMap.entries()) {
    if (now - v.at > SESSION_TTL_MS) globalDbWriteMap.delete(k)
  }
  if (globalSessions.size > MAX_MAP_SIZE) {
    const oldest = Array.from(globalSessions.entries()).sort((a, b) => a[1].lastSeenMs - b[1].lastSeenMs)
    for (let i = 0; i < oldest.length - MAX_MAP_SIZE; i++) {
      globalSessions.delete(oldest[i]![0])
      globalDbWriteMap.delete(oldest[i]![0])
    }
  }
}

export function getLiveOnlineSessions(): ActiveSessionRecord[] {
  const now = Date.now()
  pruneMaps(now)
  return Array.from(globalSessions.values()).sort((a, b) => b.lastSeenMs - a.lastSeenMs)
}

export default defineEventHandler(async (event) => {
  const body = await readBody(event).catch(() => ({}))
  const path = String(body?.path || '/').slice(0, 200)
  const ua = String(getRequestHeader(event, 'user-agent') || '')
  const { os, device, browser } = parseUserAgent(ua)

  // Non inquinare memoria né svegliare Neon per bot/scanner
  if (device === 'Bot / CLI') {
    return { ok: true, skipped: 'bot' }
  }

  const cfIp = getRequestHeader(event, 'cf-connecting-ip')
  const forwarded = getRequestHeader(event, 'x-forwarded-for')
  const realIp = getRequestHeader(event, 'x-real-ip')
  const socketIp = event.node?.req?.socket?.remoteAddress
  const ip = String(cfIp || forwarded?.split(',')[0] || realIp || socketIp || '127.0.0.1')
    .replace(/^::ffff:/, '')
    .trim()

  const user = resolveUser(event)
  const isAuthenticated = Boolean(user?.id)
  const username = isAuthenticated ? String(user.username || user.name || 'User') : null

  const rawKey = `${ip}|${ua.slice(0, 120)}\vert{}${username || 'guest'}`
  const sessionKey = crypto.createHash('sha256').update(rawKey).digest('hex').slice(0, 24)
  const now = Date.now()

  pruneMaps(now)

  globalSessions.set(sessionKey, {
    sessionKey,
    ip,
    os,
    device,
    browser,
    path,
    username,
    isAuthenticated,
    lastSeenMs: now
  })

  // Throttling scritture su Neon: massimo 1 ogni 120s per sessione (o 30s se cambia path)
  const prevWrite = globalDbWriteMap.get(sessionKey)
  const shouldPersist =
    !prevWrite ||
    now - prevWrite.at >= DB_WRITE_MIN_MS ||
    (prevWrite.path !== path && now - prevWrite.at >= DB_WRITE_PATH_CHANGE_MS)

  if (shouldPersist) {
    globalDbWriteMap.set(sessionKey, { at: now, path })

    Promise.resolve(getDb())
      .then(async (db) => {
        if (!db) return

        if (!activeSessionsSchemaReady) {
          let ddlOk = true
          await db.execute(sql`
            CREATE TABLE IF NOT EXISTS dkp_active_sessions (
              session_key VARCHAR(64) PRIMARY KEY,
              ip_address VARCHAR(128) NOT NULL,
              os_name VARCHAR(64) NOT NULL,
              device_type VARCHAR(32) NOT NULL,
              browser_name VARCHAR(64) NOT NULL,
              current_path VARCHAR(255) NOT NULL,
              username VARCHAR(120),
              is_authenticated BOOLEAN NOT NULL DEFAULT FALSE,
              last_seen TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
          `).catch(() => { ddlOk = false })
          if (ddlOk) activeSessionsSchemaReady = true
        }

        await db.execute(sql`
          INSERT INTO dkp_active_sessions (
            session_key, ip_address, os_name, device_type, browser_name, current_path, username, is_authenticated, last_seen
          )
          VALUES (
            ${sessionKey},${ip}, ${os},${device}, ${browser},${path}, ${username},${isAuthenticated}, NOW()
          )
          ON CONFLICT (session_key) DO UPDATE SET
            current_path = EXCLUDED.current_path,
            username = EXCLUDED.username,
            is_authenticated = EXCLUDED.is_authenticated,
            last_seen = NOW();
        `).catch(() => {})
      })
      .catch(() => {})
  }

  return { ok: true, sessionKey, os, device, browser, persisted: shouldPersist }
})