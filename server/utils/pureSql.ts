import { createError } from 'h3'
import type { SQL } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'

export async function queryRows<T = Record<string, any>>(query: SQL): Promise<T[]> {
  const db = await getDb()
  if (!db) {
    throw createError({ statusCode: 500, statusMessage: 'Database non disponibile' })
  }
  const res = await db.execute(query)
  if (Array.isArray(res)) return res as T[]
  return ((res as any)?.rows ?? []) as T[]
}

export async function safeCount(query: SQL): Promise<number> {
  try {
    const rows = await queryRows<{ count?: number | string }>(query)
    return Number(rows[0]?.count ?? 0)
  } catch {
    return 0
  }
}