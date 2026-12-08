// server/api/admin/gamification.post.ts
import { defineEventHandler, readBody, createError, setResponseHeader } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { extractDkpUserFromEvent } from '~~/server/utils/session'
import {
  ensureDkpGamificationSchema,
  grantUserXp,
  grantUserBadge,
  seedFoundingMemberBadges,
  processDailyStreaksCron
} from '~~/server/utils/dkpGamification'

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store, no-cache, must-revalidate')

  const db = await getDb()
  if (!db) throw createError({ statusCode: 500, statusMessage: 'Database Neon non disponibile.' })

  const sessionUser = extractDkpUserFromEvent(event)
  const isAdmin =
    String(sessionUser?.role || '').toUpperCase() === 'ADMIN' ||
    String(sessionUser?.username || '').toLowerCase() === 'alexdpl'

  if (!isAdmin) {
    throw createError({ statusCode: 403, statusMessage: 'Accesso riservato agli amministratori DKP.' })
  }

  await ensureDkpGamificationSchema(db)
  const body = await readBody(event)
  const action = String(body?.action || '').trim()

  if (action === 'adjust_xp') {
    const userId = Number(body?.userId || 0)
    const points = Math.trunc(Number(body?.points || 0))
    const reason = String(body?.reason || '').trim() || 'Variazione manuale Admin'
    if (!userId || points === 0) {
      throw createError({ statusCode: 400, statusMessage: 'Seleziona utente e punti XP diversi da 0.' })
    }
    const wallet = await grantUserXp(db, {
      userId,
      points,
      action: `[ADMIN XP] ${reason}`,
      sourceType: 'admin',
      trackStreak: false
    })
    return {
      success: true,
      message: `Saldo XP aggiornato (${points > 0 ? `+${points}` : points} XP).`,
      wallet
    }
  }

  if (action === 'adjust_pulse') {
    const userId = Number(body?.userId || 0)
    const pulseDelta = Math.trunc(Number(body?.pulseDelta || 0))
    const reason = String(body?.reason || '').trim() || 'Accredito $PULSE Admin'
    if (!userId || pulseDelta === 0) {
      throw createError({ statusCode: 400, statusMessage: 'Seleziona utente e importo $PULSE diverso da 0.' })
    }
    const wallet = await grantUserXp(db, {
      userId,
      points: 0,
      pulseDelta,
      action: `[ADMIN $PULSE] ${reason}`,
      sourceType: 'admin',
      trackStreak: false
    })
    return {
      success: true,
      message: `Saldo $PULSE aggiornato (${pulseDelta > 0 ? `+${pulseDelta}` : pulseDelta} $PULSE).`,
      wallet
    }
  }

  if (action === 'create_badge') {
    const name = String(body?.name || '').trim()
    const description = String(body?.description || '').trim()
    const iconSvg = String(body?.iconSvg || '🛡️').trim()
    const colorTone = ['emerald', 'cyan', 'violet', 'amber'].includes(String(body?.colorTone))
      ? String(body?.colorTone)
      : 'emerald'
    const triggerRule = String(body?.triggerRule || 'MANUAL').trim()

    if (!name || !description) {
      throw createError({ statusCode: 400, statusMessage: 'Nome e descrizione del badge sono obbligatori.' })
    }

    const slug = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${Date.now().toString().slice(-4)}`
    await db.execute(sql`
      INSERT INTO badges (slug, name, description, icon_svg, color_tone, trigger_rule, is_unique)
      VALUES (${slug}, ${name}, ${description}, ${iconSvg}, ${colorTone}, ${triggerRule}, FALSE);
    `)
    return { success: true, message: `Badge "${name}" (${slug}) creato con successo!` }
  }

  if (action === 'assign_badge') {
    const userId = Number(body?.userId || 0)
    const badgeId = Number(body?.badgeId || 0)
    if (!userId || !badgeId) {
      throw createError({ statusCode: 400, statusMessage: 'Seleziona utente e badge validi.' })
    }
    const res = await grantUserBadge(db, {
      userId,
      badgeSlugOrId: badgeId,
      reason: 'Assegnato manualmente da Admin'
    })
    return {
      success: true,
      message: res.awarded ? `Badge "${res.badgeName}" assegnato con successo!` : res.message
    }
  }

  if (action === 'create_quest') {
    const title = String(body?.title || '').trim()
    const description = String(body?.description || '').trim()
    const xpReward = Math.max(10, Math.trunc(Number(body?.xpReward || 50)))
    const badgeSlug = String(body?.badgeSlug || '').trim() || null
    const questType = ['standard', 'secret', 'daily'].includes(String(body?.questType))
      ? String(body?.questType)
      : 'standard'
    const secretCode = String(body?.secretCode || '').trim() || null
    const actionUrl = String(body?.actionUrl || '/nodes').trim()

    if (!title || !description) {
      throw createError({ statusCode: 400, statusMessage: 'Titolo e descrizione Quest sono obbligatori.' })
    }

    const slug = `quest-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)}-${Date.now().toString().slice(-4)}`
    await db.execute(sql`
      INSERT INTO quests (slug, title, description, xp_reward, badge_slug, quest_type, secret_code, action_url, is_active)
      VALUES (${slug}, ${title}, ${description}, ${xpReward}, ${badgeSlug}, ${questType}, ${secretCode}, ${actionUrl}, TRUE);
    `)
    return { success: true, message: `Quest "${title}" pubblicata!` }
  }

  if (action === 'assign_quest') {
    const userId = Number(body?.userId || 0)
    const questId = Number(body?.questId || 0)
    if (!userId || !questId) {
      throw createError({ statusCode: 400, statusMessage: 'Seleziona utente e Quest validi.' })
    }
    const qRes = await db.execute(sql`SELECT * FROM quests WHERE id = ${questId} LIMIT 1;`)
    const quest = extractRows(qRes)[0]
    if (!quest) throw createError({ statusCode: 404, statusMessage: 'Quest non trovata.' })

    const ins = await db.execute(sql`
      INSERT INTO user_quests (user_id, quest_id, completed_at, xp_awarded)
      VALUES (${userId}, ${questId}, NOW(), ${Number(quest.xp_reward || 50)})
      ON CONFLICT (user_id, quest_id) DO NOTHING
      RETURNING id;
    `)
    if (extractRows(ins).length === 0) {
      return { success: true, message: 'L’utente ha già completato questa Quest.' }
    }

    await grantUserXp(db, {
      userId,
      points: Number(quest.xp_reward || 50),
      action: `[ADMIN QUEST] ${quest.title}`,
      sourceType: 'quest',
      trackStreak: false
    })

    if (quest.badge_slug) {
      await grantUserBadge(db, {
        userId,
        badgeSlugOrId: String(quest.badge_slug),
        reason: `Quest assegnata da Admin: ${quest.title}`
      })
    }

    return { success: true, message: `Quest "${quest.title}" completata e premi accreditati all'utente!` }
  }

  if (action === 'toggle_quest') {
    const questId = Number(body?.questId || 0)
    await db.execute(sql`UPDATE quests SET is_active = NOT is_active WHERE id = ${questId};`)
    return { success: true, message: 'Stato Quest aggiornato.' }
  }

  if (action === 'create_bounty') {
    const title = String(body?.title || '').trim()
    const description = String(body?.description || '').trim()
    const costAmount = Math.max(10, Math.trunc(Number(body?.costAmount || 150)))
    const currency = String(body?.currency || 'PULSE').toUpperCase() === 'XP' ? 'XP' : 'PULSE'
    const badgeSlug = String(body?.badgeSlug || '').trim() || null
    const iconSvg = String(body?.iconSvg || '🏆').trim()
    const colorTone = ['emerald', 'cyan', 'violet', 'amber'].includes(String(body?.colorTone))
      ? String(body?.colorTone)
      : 'amber'

    if (!title || !description) {
      throw createError({ statusCode: 400, statusMessage: 'Titolo e descrizione Bounty sono obbligatori.' })
    }

    const slug = `bounty-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)}-${Date.now().toString().slice(-4)}`
    await db.execute(sql`
      INSERT INTO dkp_bounties (slug, title, description, cost_amount, currency, badge_slug, icon_svg, color_tone, is_active)
      VALUES (${slug}, ${title}, ${description}, ${costAmount}, ${currency}, ${badgeSlug}, ${iconSvg}, ${colorTone}, TRUE);
    `)
    return { success: true, message: `Premio Bounty "${title}" pubblicato nello Store!` }
  }

  if (action === 'seed_founding') {
    const stats = await seedFoundingMemberBadges(db)
    return {
      success: true,
      message: `Founding Members #001-#100 generati. Nuovi assegnati: ${stats.newlyAwarded} (Utenti idonei: ${stats.eligibleUsers}).`
    }
  }

  if (action === 'run_streak_cron') {
    const stats = await processDailyStreaksCron(db)
    return {
      success: true,
      message: `Streak Cron completato: ${stats.streaksReset} azzerati, ${stats.rewardsGranted} premi assegnati.`
    }
  }

  throw createError({ statusCode: 400, statusMessage: 'Azione Admin Gamification non riconosciuta.' })
})