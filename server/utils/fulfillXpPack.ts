// server/utils/fulfillXpPack.ts
import { sql } from 'drizzle-orm'
import {
  XP_PACKS_CATALOG,
  ensureDkpGamificationSchema,
  ensureUserWallet,
  grantUserXp
} from '~~/server/utils/dkpGamification'

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

export async function fulfillXpPackIfApplicable(
  db: any,
  params: { productId: string; customerEmail: string; paymentRef: string }
): Promise<{ matched: boolean; credited: boolean; xpCredited: number; pulseCredited: number }> {
  const pack = XP_PACKS_CATALOG.find((p) => p.id === params.productId)
  if (!pack) return { matched: false, credited: false, xpCredited: 0, pulseCredited: 0 }

  const email = String(params.customerEmail || '').trim().toLowerCase()
  if (!email) {
    console.warn('[XP FULFILL WARN] Email cliente mancante per', params.productId, params.paymentRef)
    return { matched: true, credited: false, xpCredited: 0, pulseCredited: 0 }
  }

  await ensureDkpGamificationSchema(db)
  const uRes = await db.execute(sql`
    SELECT id FROM users WHERE LOWER(email) = ${email} LIMIT 1;
  `)
  const dbUser = extractRows(uRes)[0]
  if (!dbUser?.id) {
    console.warn('[XP FULFILL WARN] Nessun account trovato per email:', email, params.paymentRef)
    return { matched: true, credited: false, xpCredited: 0, pulseCredited: 0 }
  }

  const userId = Number(dbUser.id)
  const totalXp = Number(pack.xpAmount || 0) + Number(pack.bonusXp || 0)
  const pulseToCredit = Number(pack.pulseAmount || 0)

  await ensureUserWallet(db, userId)
  await grantUserXp(db, {
    userId,
    points: totalXp,
    action: `[SHOP XP] ${pack.title} (+${totalXp} XP${pulseToCredit > 0 ? ` +${pulseToCredit} $PULSE` : ''} • Ref: ${params.paymentRef})`,
    sourceType: 'purchased',
    trackStreak: true
  })

  if (pulseToCredit > 0) {
    const wPulseRes: any = await db.execute(sql`
      UPDATE wallet
      SET pulse_balance = COALESCE(pulse_balance, 0) + ${pulseToCredit},
          updated_at = NOW()
      WHERE user_id = ${userId}
      RETURNING pulse_balance;
    `)
    const row = extractRows(wPulseRes)[0]
    if (row) {
      const nextPulse = Number(row.pulse_balance || 0)
      await db.execute(sql`UPDATE users SET pulse_balance = ${nextPulse} WHERE id = ${userId};`).catch(() => null)
      await db.execute(sql`UPDATE pulse_wallets SET balance = ${nextPulse} WHERE user_id = ${userId};`).catch(() => null)
    }
  }

  return { matched: true, credited: true, xpCredited: totalXp, pulseCredited: pulseToCredit }
}