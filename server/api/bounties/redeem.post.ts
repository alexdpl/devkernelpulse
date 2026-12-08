// server/api/dkp_bounties/redeem.post.ts
import { defineEventHandler, readBody, createError } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { extractDkpUserFromEvent } from '~~/server/utils/session'
import {
  BOUNTY_REWARDS_CATALOG,
  ensureDkpGamificationSchema,
  ensureUserWallet,
  redeemBountyReward
} from '~~/server/utils/dkpGamification'

export default defineEventHandler(async (event) => {
  const db = await getDb()
  if (!db) {
    throw createError({ statusCode: 500, statusMessage: 'Database Neon non disponibile.' })
  }

  const sessionUser = extractDkpUserFromEvent(event)
  if (!sessionUser?.id || Number(sessionUser.id) <= 0) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Effettua il login per riscattare premi nel Rewards Store.'
    })
  }

  const body = await readBody(event)
  const bountyId = String(body?.bountyId || body?.rewardId || body?.itemId || '').trim()
  if (!bountyId) {
    throw createError({ statusCode: 400, statusMessage: 'ID premio (bountyId) mancante.' })
  }

  const catalogItem = BOUNTY_REWARDS_CATALOG.find((item) => item.id === bountyId)
  if (!catalogItem) {
    throw createError({ statusCode: 404, statusMessage: 'Premio non trovato nel catalogo $PULSE.' })
  }

  const userId = Number(sessionUser.id)
  await ensureDkpGamificationSchema(db)
  await ensureUserWallet(db, userId)

  try {
    const result = await redeemBountyReward(db, {
      userId,
      bountyId: catalogItem.id
    })

    const nextPulse = Number(
      result?.wallet?.pulseBalance ?? result?.wallet?.pulse_balance ?? 0
    )
    const nextXp = Number(
      result?.wallet?.xpBalance ?? result?.wallet?.xp_balance ?? 0
    )

    // Allinea anche eventuale tabella legacy pulse_wallets e users
    await db.execute(sql`
      UPDATE users
      SET xp = ${nextXp}, pulse_balance = ${nextPulse}
      WHERE id = ${userId};
    `).catch(() => null)

    await db.execute(sql`
      UPDATE pulse_wallets
      SET balance = ${nextPulse}
      WHERE user_id = ${userId};
    `).catch(() => null)

    return {
      success: true,
      message: `Premio "${catalogItem.title}" riscattato! (-${catalogItem.costPulse} $PULSE)`,
      pulseBalance: nextPulse,
      xpBalance: nextXp,
      wallet: result.wallet,
      reward: result.reward || catalogItem,
      badgeAwarded: result.badgeAwarded || null
    }
  } catch (err: any) {
    const msg = String(err?.message || 'Errore durante il riscatto del premio.')
    const isInsufficient = msg.toLowerCase().includes('insufficient') || msg.toLowerCase().includes('saldo')
    throw createError({
      statusCode: isInsufficient ? 402 : 400,
      statusMessage: isInsufficient
        ? `Saldo $PULSE insufficiente per riscattare "${catalogItem.title}" (${catalogItem.costPulse} $PULSE richiesti).`
        : msg
    })
  }
})