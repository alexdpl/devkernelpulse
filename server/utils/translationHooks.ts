// server/utils/translationHooks.ts
import { sql } from 'drizzle-orm'
import {
  DKP_PRIMARY_LOCALE,
  DKP_WAVE1_LOCALES,
  normalizeLocale,
  computeContentSourceHash,
  translateAndUpsertEntity,
  type DkpLocale,
  type DkpTranslatableEntityType
} from './contentTranslations'

const inFlightEntityKeys = new Set<string>()

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export function isAutoTranslateEnabled(): boolean {
  return String(process.env.DKP_AUTO_TRANSLATE_ENABLED || 'true').trim().toLowerCase() !== 'false'
}

export function resolveAutoTranslateLocales(rawOverride?: unknown): DkpLocale[] {
  const envRaw = String(process.env.DKP_AUTO_TRANSLATE_LOCALES || '').trim()
  const candidates = Array.isArray(rawOverride) && rawOverride.length > 0
    ? rawOverride.map((v) => String(v))
    : (envRaw ? envRaw.split(/[\s,;]+/).filter(Boolean) : [...DKP_WAVE1_LOCALES])

  const unique = new Set<DkpLocale>()
  for (const item of candidates) {
    const loc = normalizeLocale(item)
    if (loc && loc !== DKP_PRIMARY_LOCALE) unique.add(loc)
  }
  return Array.from(unique)
}

export interface StaleCheckInput {
  entityType: DkpTranslatableEntityType
  entityId: string | number
  title?: string
  excerpt?: string
  content?: string
}

export async function markStaleTranslationsIfHashChanged(
  db: any,
  input: StaleCheckInput
): Promise<number> {
  if (!db) return 0
  const entityId = String(input.entityId || '').trim()
  if (!entityId) return 0

  const nextHash = computeContentSourceHash({
    sourceLocale: DKP_PRIMARY_LOCALE,
    title: input.title,
    excerpt: input.excerpt,
    content: input.content
  })

  try {
    const res = await db.execute(sql`
      UPDATE content_translations
      SET quality_status = 'stale',
          error_message = 'source_changed',
          updated_at = NOW()
      WHERE entity_type = ${input.entityType}
        AND entity_id = ${entityId}
        AND quality_status = 'verified'
        AND COALESCE(source_hash, '') <> ${nextHash}
      RETURNING id;
    `)
    return extractRows(res).length
  } catch (err: any) {
    console.warn('[translator-hook] markStale error:', err?.message || err)
    return 0
  }
}

export interface ScheduleTranslationInput {
  entityType: DkpTranslatableEntityType
  entityId: string | number
  slug?: string
  nodeId?: number
  title?: string
  excerpt?: string
  content?: string
  locales?: DkpLocale[]
  delayMs?: number
}

export function scheduleEntityTranslation(
  event: any,
  db: any,
  input: ScheduleTranslationInput
): void {
  if (!db || !isAutoTranslateEnabled()) return

  const entityId = String(input.entityId || '').trim()
  const title = String(input.title || '').trim()
  if (!entityId || !title) return

  const locales = input.locales && input.locales.length > 0
    ? input.locales.filter((l) => l !== DKP_PRIMARY_LOCALE)
    : resolveAutoTranslateLocales()
  if (locales.length === 0) return

  const lockKey = `${input.entityType}:${entityId}`
  if (inFlightEntityKeys.has(lockKey)) return

  const delayMs = Math.min(3000, Math.max(0, Number(input.delayMs ?? 400)))

  const task = (async () => {
    inFlightEntityKeys.add(lockKey)
    try {
      if (input.entityType === 'node_thread' && input.nodeId) {
        const nodeRows = extractRows(await db.execute(sql`
          SELECT COALESCE(is_private, false) AS "isPrivate"
          FROM nodes
          WHERE id = ${Number(input.nodeId)}
          LIMIT 1;
        `).catch(() => []))
        if (!nodeRows[0] || nodeRows[0].isPrivate === true) {
          return
        }
      }

      for (let i = 0; i < locales.length; i++) {
        const locale = locales[i]!
        const res = await translateAndUpsertEntity(db, {
          entityType: input.entityType,
          entityId,
          slug: input.slug,
          locale,
          sourceLocale: DKP_PRIMARY_LOCALE,
          title: input.title,
          excerpt: input.excerpt,
          content: input.content,
          force: false
        })

        if (res.status === 'failed') {
          console.warn(`[translator-hook] ${lockKey} -> ${locale} failed:`, res.errorMessage)
        }
        if (i < locales.length - 1 && res.status !== 'skipped' && delayMs > 0) {
          await sleep(delayMs)
        }
      }
    } catch (err: any) {
      console.warn(`[translator-hook] ${lockKey} error:`, err?.message || err)
    } finally {
      inFlightEntityKeys.delete(lockKey)
    }
  })()

  if (event && typeof event.waitUntil === 'function') {
    event.waitUntil(task)
  }
}