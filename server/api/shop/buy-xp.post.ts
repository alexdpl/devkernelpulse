// server/api/shop/buy-xp.post.ts
import { defineEventHandler, readBody, createError } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { sendOrderReceiptEmail } from '~~/server/utils/orderReceipt'
import { extractDkpUserFromEvent } from '~~/server/utils/session'
import {
  XP_PACKS_CATALOG,
  ensureDkpGamificationSchema,
  ensureUserWallet,
  grantUserXp
} from '~~/server/utils/dkpGamification'

function toRows(res: any): any[] {
  if (!res) return []
  if (Array.isArray(res)) return res
  if (Array.isArray(res.rows)) return res.rows
  return []
}

function generatePaymentRef(prefix = 'DKP-XP'): string {
  const raw =
    typeof globalThis !== 'undefined' && globalThis.crypto?.randomUUID
      ? globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 10).toUpperCase()
      : Math.random().toString(36).slice(2, 12).toUpperCase()
  return `${prefix}-${raw}`
}

export default defineEventHandler(async (event) => {
  const db = await getDb()
  if (!db) {
    throw createError({ statusCode: 500, statusMessage: 'Database Neon non disponibile.' })
  }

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
  const paymentRef = String(body?.paymentReference || generatePaymentRef('DKP-XP')).trim()

  const pack = XP_PACKS_CATALOG.find((p) => p.id === packId)
  if (!pack) {
    throw createError({ statusCode: 400, statusMessage: 'Pacchetto XP non valido.' })
  }

  await ensureDkpGamificationSchema(db)

  const userId = Number(sessionUser.id)
  const totalXp = Number(pack.xpAmount || 0) + Number(pack.bonusXp || 0)
  const pulseBonus = Number((pack as any).pulseBonus || 0)

  const uRes: any = await db.execute(sql`
    SELECT id, username, email
    FROM users
    WHERE id = ${userId}
    LIMIT 1;
  `)
  const dbUser = toRows(uRes)[0]
  if (!dbUser) {
    throw createError({ statusCode: 404, statusMessage: 'Utente non trovato.' })
  }

  await ensureUserWallet(db, userId)

  // 1. Registra transazione commerciale in orders
  await db.execute(sql`
    INSERT INTO orders (
      customer_email, product_id, product_name, amount, currency,
      payment_provider, payment_intent_id, status
    )
    VALUES (
      ${dbUser.email || `${dbUser.username}@devkernelpulse.org`},
      ${pack.id},
      ${`${pack.title} (+${totalXp} XP${pulseBonus > 0 ? ` +${pulseBonus} $PULSE` : ''})`},
      ${pack.priceEur},
      'EUR',
      ${paymentProvider},
      ${paymentRef},
      'completed'
    );
  `).catch(() => null)

  // 2. Accredito atomico XP su wallet + users.xp + xp_transactions
  let updatedWallet = await grantUserXp(db, {
    userId,
    points: totalXp,
    action: `[SHOP XP] ${pack.title} (+${totalXp} XP • Ref: ${paymentRef})`,
    sourceType: 'purchased',
    trackStreak: true
  })

  // 3. Se il pacchetto include bonus $PULSE, accreditalo e sincronizza ovunque
  if (pulseBonus > 0) {
    const wPulseRes: any = await db.execute(sql`
      UPDATE wallet
      SET
        pulse_balance = COALESCE(pulse_balance, 0) + ${pulseBonus},
        updated_at = NOW()
      WHERE user_id = ${userId}
      RETURNING *;
    `)
    const row = toRows(wPulseRes)[0]
    if (row) {
      const nextPulse = Number(row.pulse_balance || 0)
      await db.execute(sql`
        UPDATE users
        SET pulse_balance = ${nextPulse}
        WHERE id = ${userId};
      `).catch(() => null)

      await db.execute(sql`
        UPDATE pulse_wallets
        SET balance = ${nextPulse}
        WHERE user_id = ${userId};
      `).catch(() => null)

      updatedWallet = {
        ...updatedWallet,
        pulseBalance: nextPulse,
        pulse_balance: nextPulse
      }
    }
  }

  return {
    success: true,
    message: `Accreditati +${totalXp.toLocaleString('it-IT')} XP${pulseBonus > 0 ? ` e +${pulseBonus} $PULSE` : ''} nel tuo Wallet!`,
    wallet: updatedWallet,
    data: {
      packId: pack.id,
      xpCredited: totalXp,
      pulseCredited: pulseBonus,
      paymentReference: paymentRef,
      wallet: updatedWallet
    }
  }
})