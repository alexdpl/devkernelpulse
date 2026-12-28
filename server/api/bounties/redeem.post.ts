// server/api/bounties/redeem.post.ts
import { defineEventHandler, readBody, createError } from 'h3'
import { randomBytes } from 'node:crypto'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { extractDkpUserFromEvent } from '~~/server/utils/session'
import {
  BOUNTY_REWARDS_CATALOG,
  ensureDkpGamificationSchema,
  ensureUserWallet,
  grantUserBadge
} from '~~/server/utils/dkpGamification'

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

function toSlug(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

const LICENSE_PRODUCT_MAP: Record<string, { productId: string; tier: 'PRO' | 'ENTERPRISE'; durationDays: number; monthlyQuota: number }> = {
  API_KEY_STARTER_14D: { productId: 'dkp-api-pro-starter-14d', tier: 'PRO', durationDays: 14, monthlyQuota: 5000 },
  API_KEY_PRO_30D: { productId: 'dkp-api-pro-30d', tier: 'PRO', durationDays: 30, monthlyQuota: 50000 },
  API_KEY_PRO_90D: { productId: 'dkp-api-pro-90d', tier: 'PRO', durationDays: 90, monthlyQuota: 50000 },
  API_KEY_ENTERPRISE_30D: { productId: 'dkp-api-enterprise-30d', tier: 'ENTERPRISE', durationDays: 30, monthlyQuota: 1000000 },
  SDK_LICENSE: { productId: 'dkp-sdk-enterprise-30d', tier: 'ENTERPRISE', durationDays: 30, monthlyQuota: 1000000 }
}

export default defineEventHandler(async (event) => {
  const db = await getDb()
  if (!db) {
    throw createError({ statusCode: 500, statusMessage: 'Database Neon non disponibile.' })
  }

  const sessionUser = extractDkpUserFromEvent(event)
  const userId = Number(sessionUser?.id || 0)
  if (!Number.isSafeInteger(userId) || userId <= 0) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Effettua il login per riscattare premi nel Rewards Store.'
    })
  }

  const body = (await readBody(event).catch(() => ({}))) || {}
  const bountyId = String(body?.bountyId || body?.rewardId || body?.itemId || '').trim()
  if (!bountyId) {
    throw createError({ statusCode: 400, statusMessage: 'ID premio (bountyId) mancante.' })
  }

  const catalogItem: any = BOUNTY_REWARDS_CATALOG.find((item: any) => item.id === bountyId)
  if (!catalogItem) {
    throw createError({ statusCode: 404, statusMessage: 'Premio non trovato nel catalogo $PULSE.' })
  }

  await ensureDkpGamificationSchema(db)
  await ensureUserWallet(db, userId)

  const userRes = await db.execute(sql`
    SELECT id, username, email
    FROM users
    WHERE id = ${userId}
    LIMIT 1;
  `)
  const dbUser = extractRows(userRes)[0]
  if (!dbUser?.id) {
    throw createError({ statusCode: 401, statusMessage: 'Utente non trovato.' })
  }

  const costPulse = Math.max(1, Math.trunc(Number(catalogItem.costPulse || 0)))
  const xpBonus = Math.max(0, Math.trunc(Number(catalogItem.xpBonus || 0)))

  // 1) Decurtazione atomica $PULSE con guardia anti-saldo negativo
  const deductRes = await db.execute(sql`
    UPDATE wallet
    SET
      pulse_balance = pulse_balance - ${costPulse},
      updated_at = NOW()
    WHERE user_id = ${userId} AND pulse_balance >= ${costPulse}
    RETURNING xp_balance, earned_xp, purchased_xp, pulse_balance;
  `)
  let updatedWallet = extractRows(deductRes)[0]
  if (!updatedWallet) {
    throw createError({
      statusCode: 402,
      statusMessage: `Saldo $PULSE insufficiente per riscattare "${catalogItem.title}" (${costPulse} $PULSE richiesti).`
    })
  }

  const licenseSpec = LICENSE_PRODUCT_MAP[String(catalogItem.id)]
  let issuedLicense: any = null

  // 2) Se il premio attiva una licenza API/SDK, inseriscila in licenses (con rimborso se fallisce)
  if (licenseSpec) {
    const durationDays = Number(catalogItem.durationDays || licenseSpec.durationDays || 30)
    const expiresAt = new Date(Date.now() + durationDays * 86400000)
    const safeEmail = String(dbUser.email || '').trim() || `${String(dbUser.username || `user-${userId}`)}@pulse.devkernelpulse.org`
    const orderId = `PULSE-${catalogItem.id}-${userId}-${Date.now()}`
    const licenseKey = `DKP-PULSE-${randomBytes(8).toString('hex').toUpperCase()}`

    try {
      const licIns = await db.execute(sql`
        INSERT INTO licenses (
          user_id,
          order_id,
          customer_email,
          product_id,
          product_name,
          license_key,
          status,
          downloads_count,
          max_downloads,
          created_at,
          expires_at
        )
        VALUES (
          ${userId},
          ${orderId},
          ${safeEmail},
          ${licenseSpec.productId},
          ${String(catalogItem.title)},
          ${licenseKey},
          'active',
          0,
          10,
          NOW(),
          ${expiresAt.toISOString()}
        )
        RETURNING id, product_id AS "productId", product_name AS "productName", license_key AS "licenseKey", status, expires_at AS "expiresAt";
      `)
      const row = extractRows(licIns)[0]
      issuedLicense = {
        id: row?.id || null,
        productId: licenseSpec.productId,
        productName: String(catalogItem.title),
        licenseKey,
        tier: licenseSpec.tier,
        durationDays,
        monthlyQuota: Number(catalogItem.monthlyQuota || licenseSpec.monthlyQuota || 50000),
        expiresAt: expiresAt.toISOString()
      }
    } catch (licErr: any) {
      // Rimborso atomico $PULSE se creazione licenza fallisce
      await db.execute(sql`
        UPDATE wallet
        SET pulse_balance = pulse_balance + ${costPulse}, updated_at = NOW()
        WHERE user_id = ${userId};
      `).catch(() => null)
      console.error('[BOUNTIES REDEEM] Errore creazione licenza:', licErr?.message || licErr)
      throw createError({
        statusCode: 500,
        statusMessage: 'Impossibile emettere la licenza API in questo momento. I tuoi $PULSE sono stati rimborsati.'
      })
    }
  }

  // 3) Bonus XP associato al premio
  if (xpBonus > 0) {
    const xpRes = await db.execute(sql`
      UPDATE wallet
      SET
        xp_balance = xp_balance + ${xpBonus},
        earned_xp = earned_xp + ${xpBonus},
        updated_at = NOW()
      WHERE user_id = ${userId}
      RETURNING xp_balance, earned_xp, purchased_xp, pulse_balance;
    `)
    const xpRow = extractRows(xpRes)[0]
    if (xpRow) updatedWallet = xpRow
  }

  const nextPulse = Number(updatedWallet.pulse_balance || 0)
  const nextXp = Number(updatedWallet.xp_balance || 0)

  // 4) Allinea users e eventuale pulse_wallets legacy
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

  // 5) Ledger transazioni (xp_transactions + pulse_transactions se disponibile)
  const txLabel = `[BOUNTY] Riscatto "${catalogItem.title}" (-${costPulse} $PULSE)`
  await db.execute(sql`
    INSERT INTO xp_transactions (user_id, action, points, source_type, currency)
    VALUES (${userId}, ${txLabel}, ${-costPulse}, 'bounty', 'PULSE');
  `).catch(async () => {
    await db.execute(sql`
      INSERT INTO xp_transactions (user_id, action, points)
      VALUES (${userId}, ${txLabel}, ${-costPulse});
    `).catch(() => null)
  })

  if (xpBonus > 0) {
    const xpLabel = `[BOUNTY BONUS] ${catalogItem.title} (+${xpBonus} XP)`
    await db.execute(sql`
      INSERT INTO xp_transactions (user_id, action, points, source_type, currency)
      VALUES (${userId}, ${xpLabel}, ${xpBonus}, 'bounty', 'XP');
    `).catch(async () => {
      await db.execute(sql`
        INSERT INTO xp_transactions (user_id, action, points)
        VALUES (${userId}, ${xpLabel}, ${xpBonus});
      `).catch(() => null)
    })
  }

  await db.execute(sql`
    INSERT INTO pulse_transactions (user_id, amount, tx_type, description)
    VALUES (${userId}, ${-costPulse}, ${licenseSpec ? 'SPEND_API_PASS' : 'SPEND_REWARD'}, ${String(catalogItem.title)});
  `).catch(() => null)

  // 6) Assegnazione badge (se previsto dal catalogo)
  let badgeAwarded: string | null = null
  if (catalogItem.badgeName) {
    const slug = toSlug(String(catalogItem.badgeName))
    const badgeRes = await grantUserBadge(db, {
      userId,
      badgeSlugOrId: slug,
      reason: `Riscattato nel Rewards Store: ${catalogItem.title}`
    }).catch(() => null)
    badgeAwarded = badgeRes?.badgeName || String(catalogItem.badgeName)
  }

  const walletOut = {
    xpBalance: nextXp,
    earnedXp: Number(updatedWallet.earned_xp || 0),
    purchasedXp: Number(updatedWallet.purchased_xp || 0),
    pulseBalance: nextPulse
  }

  const msg = issuedLicense
    ? `Pass "${catalogItem.title}" attivato fino al ${new Date(issuedLicense.expiresAt).toLocaleDateString('it-IT')}! Ora puoi generare una API Key ${issuedLicense.tier} dalla tua API Console (-${costPulse} $PULSE).`
    : `Premio "${catalogItem.title}" riscattato! (-${costPulse} $PULSE${xpBonus > 0 ? `, +${xpBonus} XP` : ''})`

  return {
    success: true,
    message: msg,
    pulseBalance: nextPulse,
    xpBalance: nextXp,
    wallet: walletOut,
    reward: catalogItem,
    badgeAwarded,
    license: issuedLicense
  }
})