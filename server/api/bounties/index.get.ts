// server/api/bounties/index.get.ts
import { defineEventHandler } from 'h3'
import { getDb } from '~~/server/utils/db'
import { extractDkpUserFromEvent } from '~~/server/utils/session'
import { fetchGitHubBounties } from '~~/server/utils/githubBountyFetcher'
import {
  BOUNTY_REWARDS_CATALOG,
  ensureDkpGamificationSchema,
  ensureUserWallet
} from '~~/server/utils/dkpGamification'

export default defineEventHandler(async (event) => {
  try {
    const [liveBounties, db] = await Promise.all([
      fetchGitHubBounties(12).catch(() => []),
      getDb().catch(() => null)
    ])

    let wallet: any = null
    const sessionUser = extractDkpUserFromEvent(event)

    if (db) {
      await ensureDkpGamificationSchema(db).catch(() => null)
      if (sessionUser?.id && Number(sessionUser.id) > 0) {
        const w = await ensureUserWallet(db, Number(sessionUser.id)).catch(() => null)
        if (w) {
          wallet = {
            userId: Number(w.user_id || sessionUser.id),
            xpBalance: Number(w.xp_balance || 0),
            earnedXp: Number(w.earned_xp || 0),
            purchasedXp: Number(w.purchased_xp || 0),
            pulseBalance: Number(w.pulse_balance || 0)
          }
        }
      }
    }

    return {
      success: true,
      total: liveBounties.length,
      bounties: liveBounties,
      dkp_bounties: liveBounties,
      rewards: BOUNTY_REWARDS_CATALOG,
      wallet,
      pulseBalance: wallet ? wallet.pulseBalance : null
    }
  } catch (err: any) {
    return {
      success: false,
      message: 'Impossibile caricare la Bounty Board',
      error: err?.message || 'Errore sconosciuto'
    }
  }
})