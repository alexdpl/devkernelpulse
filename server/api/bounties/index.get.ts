// server/api/bounties/index.get.ts
import { defineEventHandler, setResponseHeader } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { extractDkpUserFromEvent } from '~~/server/utils/session'
import { fetchGitHubBounties } from '~~/server/utils/githubBountyFetcher'
import {
  BOUNTY_REWARDS_CATALOG,
  ensureDkpGamificationSchema,
  ensureUserWallet
} from '~~/server/utils/dkpGamification'

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

function safeGetDb() {
  try {
    return getDb() || null
  } catch {
    return null
  }
}

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store, no-cache, must-revalidate')

  try {
    const liveBounties = await fetchGitHubBounties(12).catch(() => [])
    const db = safeGetDb()

    let wallet: any = null
    let dkpBounties: any[] = []
    let claimedIds: string[] = []
    let sessionUser: any = null

    try {
      sessionUser = extractDkpUserFromEvent(event)
    } catch {
      sessionUser = null
    }

    if (db) {
      await ensureDkpGamificationSchema(db).catch(() => null)

      const dkpRowsRes = await db.execute(sql`
        SELECT
          id,
          title,
          category,
          difficulty,
          reward_eur AS "rewardEur",
          reward_xp AS "rewardXp",
          status,
          claimed_by AS "claimedBy",
          repo_url AS "repoUrl",
          description,
          created_at AS "createdAt"
        FROM dkp_bounties
        ORDER BY id DESC
        LIMIT 50;
      `).catch(() => null)
      if (dkpRowsRes) {
        dkpBounties = extractRows(dkpRowsRes)
      }

      if (sessionUser?.id && Number(sessionUser.id) > 0) {
        const userId = Number(sessionUser.id)
        const w = await ensureUserWallet(db, userId).catch(() => null)
        if (w) {
          wallet = {
            userId: Number(w.user_id || userId),
            xpBalance: Number(w.xp_balance || 0),
            earnedXp: Number(w.earned_xp || 0),
            purchasedXp: Number(w.purchased_xp || 0),
            pulseBalance: Number(w.pulse_balance || 0)
          }
        }

        const claimRes = await db.execute(sql`
          SELECT bounty_id AS "bountyId"
          FROM dkp_bounty_claims
          WHERE user_id = ${userId};
        `).catch(() => null)
        if (claimRes) {
          claimedIds = extractRows(claimRes)
            .map((r: any) => String(r?.bountyId || '').trim())
            .filter(Boolean)
        }
      }
    }

    return {
      success: true,
      total: liveBounties.length,
      bounties: liveBounties,
      dkp_bounties: dkpBounties,
      claimedIds,
      githubStatus: liveBounties.length > 0 ? 'ok' : 'unavailable',
      rewards: BOUNTY_REWARDS_CATALOG,
      wallet,
      pulseBalance: wallet ? wallet.pulseBalance : null
    }
  } catch (err: any) {
    return {
      success: false,
      total: 0,
      bounties: [],
      dkp_bounties: [],
      claimedIds: [],
      message: 'Impossibile caricare la Bounty Board',
      error: err?.message || 'Errore sconosciuto'
    }
  }
})
