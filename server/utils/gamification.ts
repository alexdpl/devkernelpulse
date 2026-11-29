// server/utils/gamification.ts
import { getDb } from '~~/server/utils/db'
import { XP_RULES_V2, grantUserXp, grantUserBadge } from '~~/server/utils/dkpGamification'

export const GamificationRules = {
  POST_ORIGINAL: XP_RULES_V2.POST_ORIGINAL,       // +150 XP
  NEW_THREAD: XP_RULES_V2.THREAD_ORIGINAL,        // +50 XP
  NEW_COMMENT: XP_RULES_V2.REPLY_USEFUL,          // +15 XP
  ACCEPTED_SOLUTION: XP_RULES_V2.REPLY_ACCEPTED,  // +15 XP
  QUEST_STANDARD: XP_RULES_V2.QUEST_STANDARD,     // +50 XP
  QUEST_MAJOR: XP_RULES_V2.QUEST_MAJOR,           // +100 XP
  BUG_REPORT: XP_RULES_V2.BUG_REPORT,             // +150 XP
  UPVOTE_RECEIVED: XP_RULES_V2.LIKE_UPVOTE        // 0 XP (aumenta solo visibilità/ranking)
}

export async function awardNodeXpAndBadges(userId: number, action: string, points: number) {
  const db = await getDb()
  if (!db || !userId) return

  // I Like/Upvote aumentano solo il ranking di visibilità: non accreditano XP
  if (points <= 0) return

  const wallet = await grantUserXp(db, {
    userId,
    points,
    action,
    sourceType: 'earned',
    trackStreak: true
  })

  const actLower = action.toLowerCase()
  if (actLower.includes('thread') || actLower.includes('articolo') || actLower.includes('post')) {
    await grantUserBadge(db, {
      userId,
      badgeSlugOrId: 'first-commit',
      reason: 'Primo contributo tecnico originale pubblicato'
    }).catch(() => null)
  }

  if (actLower.includes('bug')) {
    await grantUserBadge(db, {
      userId,
      badgeSlugOrId: 'bug-hunter',
      reason: 'Bug Report verificato'
    }).catch(() => null)
  }

  const totalXp = Number(wallet?.xp_balance || 0)
  if (totalXp >= 500) {
    await grantUserBadge(db, {
      userId,
      badgeSlugOrId: 'top-debater',
      reason: 'Raggiunti 500 XP nella community'
    }).catch(() => null)
  }
  if (totalXp >= 1500) {
    await grantUserBadge(db, {
      userId,
      badgeSlugOrId: 'node-architect',
      reason: 'Raggiunti 1.500 XP nell’ecosistema DKP'
    }).catch(() => null)
  }
}