// server/api/user/xp/award.post.ts
import { defineEventHandler, readBody, createError } from 'h3'
import { getDb } from '~~/server/utils/db'
import { extractDkpUserFromEvent } from '~~/server/utils/session'
import { isServerSuperAdmin } from '~~/server/utils/rbac'
import { grantUserXp } from '~~/server/utils/dkpGamification'

const MAX_AWARD_ABS = 100000

export default defineEventHandler(async (event) => {
  const sessionUser = extractDkpUserFromEvent(event)
  const sessionUserId = Number(sessionUser?.id || 0)
  if (!Number.isSafeInteger(sessionUserId) || sessionUserId <= 0) {
    throw createError({ statusCode: 401, statusMessage: 'Autenticazione richiesta.' })
  }
  if (!isServerSuperAdmin(sessionUser)) {
    throw createError({ statusCode: 403, statusMessage: 'Solo un amministratore puo assegnare XP manualmente.' })
  }

  const db = await getDb()
  if (!db) {
    throw createError({ statusCode: 503, statusMessage: 'Database Neon non disponibile.' })
  }

  const body = (await readBody(event).catch(() => ({}))) || {}
  const { userId: rawTargetUserId, amount, points, actionType, action, description } = body

  const targetUserId = rawTargetUserId !== undefined ? Number(rawTargetUserId) : sessionUserId
  if (!Number.isSafeInteger(targetUserId) || targetUserId <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'userId non valido.' })
  }

  const numAmount = Math.trunc(Number(amount ?? points ?? 0))
  const resolvedAction = String(action || actionType || description || '').trim()

  if (!Number.isFinite(numAmount) || numAmount === 0 || Math.abs(numAmount) > MAX_AWARD_ABS || !resolvedAction) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Parametri amount/points (diverso da 0, max +-100000) e action/actionType obbligatori.'
    })
  }

  const finalAction = description && description !== resolvedAction
    ? `${resolvedAction}: ${String(description).trim()}`
    : resolvedAction

  const wallet = await grantUserXp(db, {
    userId: targetUserId,
    points: numAmount,
    action: finalAction,
    sourceType: 'admin',
    trackStreak: false
  })

  return {
    success: true,
    message: `Assegnati ${numAmount > 0 ? `+${numAmount}` : numAmount} XP con successo`,
    data: { userId: targetUserId, points: numAmount, action: finalAction, wallet }
  }
})
