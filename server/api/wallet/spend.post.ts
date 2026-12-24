// server/api/wallet/spend.post.ts
import { defineEventHandler, readBody, createError } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { extractDkpUserFromEvent } from '~~/server/utils/session'
import {
  BOUNTY_REWARDS_CATALOG,
  ensureDkpGamificationSchema,
  ensureUserWallet,
  grantUserBadge
} from '~~/server/utils/dkpGamification'

const LEGACY_PERKS: Record<string, { type: 'profile_badge' | 'name_color' | 'boost'; value?: string; duration?: string }> = {
  BADGE_PRO: { type: 'profile_badge', value: 'badge-pro-gold' },
  COLOR_NEON: { type: 'name_color', value: '#00dc82' },
  BOOST_SHOWCASE: { type: 'boost', duration: '48h' }
}

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

function toSlug(name: string): string {
  return name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
}

export default defineEventHandler(async (event) => {
  const sessionUser = extractDkpUserFromEvent(event)
  const userId = Number(sessionUser?.id || 0)
  if (!Number.isSafeInteger(userId) || userId <= 0) {
    throw createError({ statusCode: 401, statusMessage: 'Effettua il login per spendere $PULSE.' })
  }

  const body = (await readBody(event).catch(() => ({}))) || {}
  const itemId = String(body?.itemId || '').trim()
  const perk = LEGACY_PERKS[itemId]
  const catalogItem: any = BOUNTY_REWARDS_CATALOG.find((c: any) => c.id === itemId)

  if (!perk || !catalogItem) {
    throw createError({ statusCode: 400, statusMessage: 'Articolo non valido o inesistente' })
  }

  const costPulse = Math.max(1, Math.trunc(Number(catalogItem.costPulse || 0)))
  const db = await getDb()
  if (!db) {
    throw createError({ statusCode: 500, statusMessage: 'Database Neon non disponibile.' })
  }

  await ensureDkpGamificationSchema(db)
  await ensureUserWallet(db, userId)

  // Decurtazione atomica su wallet con guardia anti-saldo negativo
  const deductRes = await db.execute(sql`
    UPDATE wallet
    SET pulse_balance = pulse_balance - ${costPulse}, updated_at = NOW()
    WHERE user_id = ${userId} AND pulse_balance >= ${costPulse}
    RETURNING pulse_balance;
  `)
  const updatedWallet = extractRows(deductRes)[0]
  if (!updatedWallet) {
    throw createError({
      statusCode: 402,
      statusMessage: `Saldo $PULSE insufficiente. Costo: ${costPulse} $PULSE.`
    })
  }

  const nextBalance = Number(updatedWallet.pulse_balance || 0)

  await db.execute(sql`
    UPDATE users SET pulse_balance = ${nextBalance} WHERE id = ${userId};
  `).catch(() => null)

  if (perk.type === 'name_color' && perk.value) {
    await db.execute(sql`
      UPDATE users SET name_color = ${perk.value} WHERE id = ${userId};
    `).catch(() => null)
  } else if (perk.type === 'profile_badge' && perk.value) {
    await db.execute(sql`
      UPDATE users SET profile_badge = ${perk.value} WHERE id = ${userId};
    `).catch(() => null)
  }

  if (catalogItem.badgeName) {
    await grantUserBadge(db, {
      userId,
      badgeSlugOrId: toSlug(String(catalogItem.badgeName)),
      reason: `Acquisto store interno: ${catalogItem.title}`
    }).catch(() => null)
  }

  await db.execute(sql`
    INSERT INTO pulse_transactions (user_id, amount, tx_type, description)
    VALUES (${userId}, ${-costPulse}, ${`SPEND_${perk.type.toUpperCase()}`}, ${String(catalogItem.title)});
  `).catch(() => null)

  return {
    success: true,
    message: `Acquisto confermato! Hai speso ${costPulse} $PULSE.`,
    newBalance: nextBalance,
    pulseBalance: nextBalance
  }
})
