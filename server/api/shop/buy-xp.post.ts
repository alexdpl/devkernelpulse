// server/api/shop/buy-xp.post.ts
import { defineEventHandler, readBody, createError } from 'h3'
import { sql } from 'drizzle-orm'
import crypto from 'node:crypto'
import { getDb } from '~~/server/utils/db'
import { extractDkpUserFromEvent } from '~~/server/utils/session'
import {
  XP_PACKS_CATALOG,
  ensureDkpGamificationSchema,
  grantUserXp
} from '~~/server/utils/dkpGamification'

export default defineEventHandler(async (event) => {
  const db = await getDb()
  if (!db) throw createError({ statusCode: 500, statusMessage: 'Database Neon non disponibile.' })

  const sessionUser = extractDkpUserFromEvent(event)
  if (!sessionUser?.id || Number(sessionUser.id) <= 0) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Effettua il login per acquistare pacchetti XP.'
    })
  }

  const body = await readBody(event)
  const packId = String(body?.packId || body?.packageId || '').trim()
  const paymentProvider = String(body?.paymentProvider || 'stripe').trim()
  const paymentRef = String(body?.paymentReference || `DKP-XP-${crypto.randomBytes(5).toString('hex').toUpperCase()}`)

  const pack = XP_PACKS_CATALOG.find((p) => p.id === packId)
  if (!pack) {
    throw createError({ statusCode: 400, statusMessage: 'Pacchetto XP non valido.' })
  }

  await ensureDkpGamificationSchema(db)

  const userId = Number(sessionUser.id)
  const totalXp = pack.xpAmount + pack.bonusXp

  const uRes: any = await db.execute(sql`
    SELECT id, username, email FROM users WHERE id = ${userId} LIMIT 1;
  `)
  const dbUser = (Array.isArray(uRes) ? uRes : (uRes?.rows || []))[0]
  if (!dbUser) {
    throw createError({ statusCode: 404, statusMessage: 'Utente non trovato.' })
  }

  // 1. Registra transazione commerciale in orders
  await db.execute(sql`
    INSERT INTO orders (
      customer_email, product_id, product_name, amount, currency,
      payment_provider, payment_intent_id, status
    )
    VALUES (
      ${dbUser.email || `${dbUser.username}@devkernelpulse.org`},
      ${pack.id},
      ${`${pack.title} (+${totalXp} XP)`},
      ${pack.priceEur},
      'EUR',
      ${paymentProvider},
      ${paymentRef},
      'completed'
    );
  `).catch(() => null)

  // 2. Aggiornamento atomico Wallet + users.xp + xp_transactions
  const updatedWallet = await grantUserXp(db, {
    userId,
    points: totalXp,
    action: `[SHOP XP] ${pack.title} (+${totalXp} XP • Ref: ${paymentRef})`,
    sourceType: 'purchased',
    trackStreak: true
  })

  return {
    success: true,
    message: `Accreditati +${totalXp.toLocaleString('it-IT')} XP nel tuo Wallet!`,
    data: {
      packId: pack.id,
      xpCredited: totalXp,
      paymentReference: paymentRef,
      wallet: updatedWallet
    }
  }
})