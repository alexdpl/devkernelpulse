// server/api/user/wallet.get.ts
import { defineEventHandler, createError, setResponseHeader } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { extractDkpUserFromEvent } from '~~/server/utils/session'
import * as dkpGam from '~~/server/utils/dkpGamification'

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

const FALLBACK_REWARDS_CATALOG = [
  { id: 'BADGE_PRO', title: 'Badge Pro VIP Dorato', description: 'Badge VIP esclusivo permanente sul profilo.', costPulse: 50, badgeName: 'Pro VIP', icon: '👑' },
  { id: 'COLOR_NEON', title: 'Aura Nome Cyan / Emerald Neon', description: 'Illumina il tuo handle @username nella leaderboard.', costPulse: 35, badgeName: 'Neon Pioneer', icon: '💠' },
  { id: 'BADGE_ARCHITECT', title: 'Badge Verified Kernel Architect', description: 'Certifica il tuo status di contributore tecnico.', costPulse: 120, badgeName: 'Kernel Architect', icon: '🛡️' },
  { id: 'BOOST_SHOWCASE', title: 'Boost Project Showcase (48h)', description: 'Metti in evidenza il tuo post in homepage per 48h.', costPulse: 100, badgeName: null, icon: '🚀' },
  { id: 'ADS_STARTER_VOUCHER', title: 'Voucher Campagna ADS (+250 Click)', description: 'Credito sponsorizzato nel network DKP.', costPulse: 180, badgeName: 'Network Sponsor', icon: '📢' },
  { id: 'AI_SCAN_PASS', title: 'AI Security Pass (50 Audit SAST)', description: '50 scansioni approfondite di sicurezza nel Vault.', costPulse: 150, badgeName: 'Security Auditor', icon: '🤖' },
  { id: 'VAULT_PRIORITY_SEAL', title: 'Sigillo Vault SHA-256 Priority', description: 'Notarizzazione prioritaria con badge Vault Master.', costPulse: 200, badgeName: 'Vault Master', icon: '🔐' },
  { id: 'XP_SURGE_PACK', title: 'Boost +500 XP Instant Rank', description: 'Accelera la scalata di livello e Rank Tier.', costPulse: 90, badgeName: null, icon: '⚡' },
  { id: 'SDK_LICENSE', title: 'Licenza DKP SDK Enterprise', description: 'Accesso prioritario senza rate-limit alle API DKP.', costPulse: 300, badgeName: 'SDK Enterprise', icon: '🔑' },
  { id: 'KERNEL_COUNCIL_PASS', title: 'Kernel Governance Council Pass', description: 'Diritto di voto roadmap e badge Founding Council.', costPulse: 400, badgeName: 'Founding Council', icon: '🏛️' }
]

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate')
  setResponseHeader(event, 'Pragma', 'no-cache')

  const db = await getDb()
  if (!db) throw createError({ statusCode: 500, statusMessage: 'Database Neon non disponibile.' })

  const sessionUser = extractDkpUserFromEvent(event)
  if (!sessionUser?.id || Number(sessionUser.id) <= 0) {
    throw createError({ statusCode: 401, statusMessage: 'Sessione non autenticata.' })
  }

  const userId = Number(sessionUser.id)
  if (typeof dkpGam.ensureDkpGamificationSchema === 'function') {
    await dkpGam.ensureDkpGamificationSchema(db).catch(() => null)
  }

  const wallet =
    typeof dkpGam.ensureUserWallet === 'function'
      ? await dkpGam.ensureUserWallet(db, userId).catch(() => null)
      : null

  let transactions: any[] = []
  try {
    const txRes = await db.execute(sql`
      SELECT
        id,
        action,
        points,
        COALESCE(source_type, 'earned') AS source_type,
        COALESCE(currency, 'XP') AS currency,
        COALESCE(created_at, NOW()) AS created_at
      FROM xp_transactions
      WHERE user_id = ${userId}
      ORDER BY id DESC
      LIMIT 40;
    `)
    transactions = extractRows(txRes)
  } catch {
    transactions = []
  }

  let badges: any[] = []
  try {
    const badgesRes = await db.execute(sql`
      SELECT
        b.id,
        b.slug,
        b.name,
        b.description,
        b.icon_svg,
        b.color_tone,
        b.is_unique,
        ub.awarded_at,
        ub.reason
      FROM user_badges ub
      JOIN badges b ON b.id = ub.badge_id
      WHERE ub.user_id = ${userId}
      ORDER BY ub.awarded_at DESC;
    `)
    badges = extractRows(badgesRes)
  } catch {
    badges = []
  }

  // Costruisce il catalogo premi dal modulo gamification senza interrogare colonne inesistenti su `dkp_bounties`
  const ownedBadgeNames = new Set(
    badges.map((b: any) => String(b.name || b.slug || '').trim().toLowerCase())
  )
  const catalogSource = Array.isArray((dkpGam as any).BOUNTY_REWARDS_CATALOG)
    ? (dkpGam as any).BOUNTY_REWARDS_CATALOG
    : FALLBACK_REWARDS_CATALOG

  const rewardsCatalog = catalogSource.map((item: any, idx: number) => {
    const bName = item.badgeName || item.badge_name || null
    return {
      id: item.id || idx + 1,
      slug: String(item.id || `reward-${idx + 1}`).toLowerCase(),
      title: String(item.title || item.name || 'Premio DKP'),
      description: String(item.description || ''),
      cost_amount: Number(item.costPulse ?? item.cost_amount ?? 50),
      currency: 'PULSE',
      badge_slug: bName,
      icon_svg: item.icon || '🎁',
      color_tone: 'emerald',
      redeemed: bName ? ownedBadgeNames.has(String(bName).trim().toLowerCase()) : false,
      redeemed_at: null
    }
  })

  let streak = { current_streak: 0, longest_streak: 0, last_active_date: null }
  try {
    const streakRes = await db.execute(sql`
      SELECT current_streak, longest_streak, last_active_date::text AS last_active_date
      FROM user_streaks
      WHERE user_id = ${userId}
      LIMIT 1;
    `)
    const sRow = extractRows(streakRes)[0]
    if (sRow) streak = sRow
  } catch {}

  return {
    success: true,
    wallet: {
      xpBalance: Number(wallet?.xp_balance || 0),
      earnedXp: Number(wallet?.earned_xp || 0),
      purchasedXp: Number(wallet?.purchased_xp || 0),
      pulseBalance: Number(wallet?.pulse_balance || 0)
    },
    streak,
    badges,
    bounties: rewardsCatalog,
    dkp_bounties: rewardsCatalog,
    transactions,
    packs: Array.isArray(dkpGam.XP_PACKS_CATALOG) ? dkpGam.XP_PACKS_CATALOG : []
  }
})