// server/api/admin/gamification.post.ts
import { defineEventHandler, readBody, createError } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { verifyAdminOrCronAuth } from '~~/server/utils/cronAuth'
import {
  ensureDkpGamificationSchema,
  grantUserXp,
  grantUserBadge,
  seedFoundingMemberBadges,
  processDailyStreaksCron
} from '~~/server/utils/dkpGamification'

function slugify(val: string) {
  return val
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export default defineEventHandler(async (event) => {
  const db = await getDb()
  if (!db) throw createError({ statusCode: 500, statusMessage: 'Database offline' })

  await verifyAdminOrCronAuth(event, db)
  await ensureDkpGamificationSchema(db)

  const body = await readBody(event)
  const action = String(body?.action || '').trim()

  if (action === 'adjust_xp') {
    const userId = Number(body?.userId)
    const points = Math.trunc(Number(body?.points || 0))
    const reason = String(body?.reason || '').trim()
    if (!userId || !points || !reason) {
      throw createError({ statusCode: 400, statusMessage: 'Utente, importo XP e motivo sono obbligatori.' })
    }
    const wallet = await grantUserXp(db, {
      userId,
      points,
      action: `[ADMIN] ${reason}`,
      sourceType: 'admin',
      trackStreak: false
    })
    return {
      success: true,
      message: `Operazione XP registrata (${points > 0 ? `+${points}` : points} XP).`,
      wallet
    }
  }

  if (action === 'create_badge') {
    const name = String(body?.name || '').trim()
    const description = String(body?.description || '').trim()
    const iconSvg = String(body?.iconSvg || '🛡️').trim()
    const colorTone = ['emerald', 'cyan', 'violet', 'amber'].includes(String(body?.colorTone))
      ? String(body.colorTone)
      : 'emerald'
    const triggerRule = String(body?.triggerRule || 'MANUAL').trim()
    const slug = slugify(name) || `badge-${Date.now()}`

    if (!name || !description) {
      throw createError({ statusCode: 400, statusMessage: 'Nome e descrizione del badge sono obbligatori.' })
    }

    await db.execute(sql`
      INSERT INTO badges (slug, name, description, icon_svg, color_tone, trigger_rule, is_unique)
      VALUES (${slug}, ${name}, ${description}, ${iconSvg}, ${colorTone}, ${triggerRule}, FALSE)
      ON CONFLICT (slug) DO UPDATE SET
        name = EXCLUDED.name,
        description = EXCLUDED.description,
        icon_svg = EXCLUDED.icon_svg,
        color_tone = EXCLUDED.color_tone,
        trigger_rule = EXCLUDED.trigger_rule;
    `)

    return { success: true, message: `Badge "${name}" creato (${colorTone.toUpperCase()})!` }
  }

  if (action === 'assign_badge') {
    const userId = Number(body?.userId)
    const badgeId = Number(body?.badgeId)
    const res = await grantUserBadge(db, {
      userId,
      badgeSlugOrId: badgeId,
      reason: 'Assegnato manualmente dal pannello Admin'
    })
    if (!res.awarded) {
      throw createError({ statusCode: 409, statusMessage: res.message })
    }
    return { success: true, message: `Badge "${res.badgeName}" assegnato con successo!` }
  }

  if (action === 'seed_founding') {
    const stats = await seedFoundingMemberBadges(db)
    return {
      success: true,
      message: `Generati 100 Founding Member (#001-#100) • Nuovi assegnati: ${stats.newlyAwarded}/${stats.eligibleUsers}.`,
      stats
    }
  }

  if (action === 'create_quest') {
    const title = String(body?.title || '').trim()
    const description = String(body?.description || '').trim()
    const xpReward = Math.max(10, Number(body?.xpReward || 50))
    const badgeSlug = String(body?.badgeSlug || '').trim() || null
    const questType = ['standard', 'secret', 'daily'].includes(String(body?.questType))
      ? String(body.questType)
      : 'standard'
    const secretCode = String(body?.secretCode || '').trim() || null
    const actionUrl = String(body?.actionUrl || '/nodes').trim()
    const slug = slugify(title) || `quest-${Date.now()}`

    if (!title || !description) {
      throw createError({ statusCode: 400, statusMessage: 'Titolo e descrizione della Quest sono obbligatori.' })
    }

    await db.execute(sql`
      INSERT INTO quests (slug, title, description, xp_reward, badge_slug, quest_type, secret_code, action_url, is_active)
      VALUES (${slug}, ${title}, ${description}, ${xpReward}, ${badgeSlug}, ${questType}, ${secretCode}, ${actionUrl}, TRUE);
    `)

    return { success: true, message: `Quest "${title}" pubblicata (+${xpReward} XP)!` }
  }

  if (action === 'toggle_quest') {
    const questId = Number(body?.questId)
    await db.execute(sql`UPDATE quests SET is_active = NOT is_active WHERE id = ${questId};`)
    return { success: true, message: 'Stato Quest aggiornato.' }
  }

  if (action === 'run_streak_cron') {
    const res = await processDailyStreaksCron(db)
    return {
      success: true,
      message: `Cron Streak eseguito: ${res.rewardsGranted} premi assegnati, ${res.streaksReset} streak azzerate.`
    }
  }

  throw createError({ statusCode: 400, statusMessage: 'Azione non valida.' })
})