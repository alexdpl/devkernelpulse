// server/api/quests/complete.post.ts
import { defineEventHandler, readBody, createError } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { extractDkpUserFromEvent } from '~~/server/utils/session'
import {
  ensureDkpGamificationSchema,
  grantUserXp,
  grantUserBadge
} from '~~/server/utils/dkpGamification'

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

export default defineEventHandler(async (event) => {
  const db = await getDb()
  if (!db) throw createError({ statusCode: 500, statusMessage: 'Database Neon non disponibile.' })

  const sessionUser = extractDkpUserFromEvent(event)
  if (!sessionUser?.id || Number(sessionUser.id) <= 0) {
    throw createError({ statusCode: 401, statusMessage: 'Effettua il login per completare e riscattare le Quest.' })
  }

  await ensureDkpGamificationSchema(db)
  const userId = Number(sessionUser.id)
  const body = await readBody(event)
  const questId = Number(body?.questId || 0)
  const secretCode = String(body?.secretCode || '').trim().toUpperCase()

  const qRes = questId
    ? await db.execute(sql`SELECT * FROM quests WHERE id = ${questId} AND is_active = TRUE LIMIT 1;`)
    : await db.execute(sql`SELECT * FROM quests WHERE UPPER(TRIM(secret_code)) = ${secretCode} AND is_active = TRUE LIMIT 1;`)

  const quest = extractRows(qRes)[0]
  if (!quest) {
    throw createError({ statusCode: 404, statusMessage: 'Stringa segreta non valida o Quest non trovata.' })
  }

  const already = await db.execute(sql`
    SELECT id FROM user_quests WHERE user_id = ${userId} AND quest_id = ${Number(quest.id)} LIMIT 1;
  `)
  if (extractRows(already).length > 0) {
    throw createError({ statusCode: 409, statusMessage: 'Hai già completato questa Quest!' })
  }

  if (quest.secret_code && String(quest.secret_code).trim().toUpperCase() !== secretCode) {
    throw createError({ statusCode: 403, statusMessage: 'Stringa segreta errata. Controlla il Footer di DevKernelPulse!' })
  }

  // Verifica requisiti automatici per Quest standard
  if (quest.slug === 'quest-first-thread') {
    const cRes = await db.execute(sql`SELECT COUNT(*)::int AS c FROM node_posts WHERE author_id = ${userId};`)
    if (Number(extractRows(cRes)[0]?.c || 0) < 1) {
      throw createError({ statusCode: 400, statusMessage: 'Pubblica prima almeno un thread in /nodes per riscattare!' })
    }
  } else if (quest.slug === 'quest-notarize-vault') {
    const cRes = await db.execute(sql`SELECT COUNT(*)::int AS c FROM vault_certificates WHERE user_id = ${userId};`).catch(() => [])
    if (Number(extractRows(cRes)[0]?.c || 0) < 1) {
      throw createError({ statusCode: 400, statusMessage: 'Notarizza prima almeno uno snippet nel Proof of Code Vault!' })
    }
  } else if (quest.slug === 'quest-streak-7') {
    const sRes = await db.execute(sql`SELECT current_streak FROM user_streaks WHERE user_id = ${userId} LIMIT 1;`)
    if (Number(extractRows(sRes)[0]?.current_streak || 0) < 7) {
      throw createError({ statusCode: 400, statusMessage: 'Raggiungi almeno 7 giorni consecutivi di streak attivo!' })
    }
  }

  const xpReward = Number(quest.xp_reward || 50)
  await db.execute(sql`
    INSERT INTO user_quests (user_id, quest_id, completed_at, xp_awarded)
    VALUES (${userId}, ${Number(quest.id)}, NOW(), ${xpReward});
  `)

  await grantUserXp(db, {
    userId,
    points: xpReward,
    action: `[QUEST] ${quest.title} (+${xpReward} XP)`,
    sourceType: 'quest',
    trackStreak: true
  })

  let unlockedBadge: string | null = null
  if (quest.badge_slug) {
    const bRes = await grantUserBadge(db, {
      userId,
      badgeSlugOrId: String(quest.badge_slug),
      reason: `Quest completata: ${quest.title}`
    })
    if (bRes.awarded) unlockedBadge = bRes.badgeName || String(quest.badge_slug)
  }

  return {
    success: true,
    message: unlockedBadge
      ? `Quest completata! +${xpReward} XP e Badge "${unlockedBadge}" sbloccato!`
      : `Quest completata! +${xpReward} XP accreditati nel Wallet!`
  }
})