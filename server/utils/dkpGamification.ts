// server/utils/dkpGamification.ts
import { sql } from 'drizzle-orm'

export const XP_RULES_V2 = {
  POST_ORIGINAL: 150,      // Post Tecnico Originale (Blog)
  THREAD_ORIGINAL: 50,     // Thread Tecnico Originale (Nodes)
  REPLY_USEFUL: 15,        // Reply Utile (Commento)
  REPLY_ACCEPTED: 15,      // Reply Accettato (Soluzione)
  QUEST_STANDARD: 50,      // Quest Standard / Secret Quest
  QUEST_MAJOR: 100,        // Quest Avanzata
  BUG_REPORT: 150,         // Bug Report Verificato
  STREAK_7_DAYS: 150,      // 7 Giorni Consecutivi
  LIKE_UPVOTE: 0           // I Like danno 0 XP: aumentano solo visibilità e ranking
} as const

export interface XpShopPack {
  id: string
  title: string
  currency: 'XP' | 'PULSE'
  xpAmount: number
  bonusXp: number
  pulseAmount: number
  priceEur: number
  badgeLabel: string
  description: string
  highlighted?: boolean
}

export const BOUNTY_REWARDS_CATALOG = [
  { id: 'BADGE_PRO', title: 'Badge Pro VIP Dorato', costPulse: 50, badgeName: 'Pro VIP', xpBonus: 50 },
  { id: 'COLOR_NEON', title: 'Aura Nome Cyan / Emerald Neon', costPulse: 35, badgeName: 'Neon Pioneer', xpBonus: 25 },
  { id: 'BADGE_ARCHITECT', title: 'Badge Verified Kernel Architect', costPulse: 120, badgeName: 'Kernel Architect', xpBonus: 150 },
  { id: 'BOOST_SHOWCASE', title: 'Boost Project Showcase (48h)', costPulse: 100, badgeName: null, xpBonus: 75 },
  { id: 'ADS_STARTER_VOUCHER', title: 'Voucher Campagna ADS (+250 Click)', costPulse: 180, badgeName: 'Network Sponsor', xpBonus: 120 },
  { id: 'AI_SCAN_PASS', title: 'AI Security Pass (50 Audit SAST)', costPulse: 150, badgeName: 'Security Auditor', xpBonus: 100 },
  { id: 'VAULT_PRIORITY_SEAL', title: 'Sigillo Vault SHA-256 Priority', costPulse: 200, badgeName: 'Vault Master', xpBonus: 200 },
  { id: 'XP_SURGE_PACK', title: 'Boost +500 XP Instant Rank', costPulse: 90, badgeName: null, xpBonus: 500 },
  { id: 'SDK_LICENSE', title: 'Licenza DKP SDK Enterprise (30gg)', costPulse: 2000, badgeName: 'SDK Enterprise', xpBonus: 500, tier: 'ENTERPRISE', durationDays: 30, monthlyQuota: 1000000, category: 'API Keys' },
  { id: 'KERNEL_COUNCIL_PASS', title: 'Kernel Governance Council Pass', costPulse: 400, badgeName: 'Founding Council', xpBonus: 400 },
  {
    id: 'API_KEY_STARTER_14D',
    title: 'API Key Dev Boost (5.000 req · 14gg)',
    costPulse: 120,
    badgeName: 'API Grinder',
    xpBonus: 75,
    tier: 'PRO',
    durationDays: 14,
    monthlyQuota: 5000,
    category: 'API Keys'
  },
  {
    id: 'API_KEY_PRO_30D',
    title: 'API Key PRO Pass (25.000 req · 30gg)',
    costPulse: 350,
    badgeName: 'Pro Grinder',
    xpBonus: 200,
    tier: 'PRO',
    durationDays: 30,
    monthlyQuota: 50000,
    category: 'API Keys'
  },
  {
    id: 'API_KEY_PRO_90D',
    title: 'API Key PRO Season Pass (90gg)',
    costPulse: 900,
    badgeName: 'Season Architect',
    xpBonus: 500,
    tier: 'PRO',
    durationDays: 90,
    monthlyQuota: 50000,
    category: 'API Keys'
  },
  {
    id: 'API_KEY_ENTERPRISE_30D',
    title: 'API Key Enterprise Sandbox (100.000 req · 30gg)',
    costPulse: 1800,
    badgeName: 'Kernel Sovereign',
    xpBonus: 1000,
    tier: 'ENTERPRISE',
    durationDays: 30,
    monthlyQuota: 1000000,
    category: 'API Keys'
  }
]

export const XP_PACKS_CATALOG: XpShopPack[] = [
  {
    id: 'xp-pack-500',
    title: 'Starter Kernel Pack (500 XP + 50 $PULSE)',
    currency: 'XP',
    xpAmount: 500,
    bonusXp: 0,
    pulseAmount: 50,
    priceEur: 4.99,
    badgeLabel: 'XP STARTER',
    description: 'Accredito immediato di 500 XP + 50 $PULSE sul tuo Wallet Pure SQL.'
  },
  {
    id: 'xp-pack-1500',
    title: 'Builder Surge Pack (1.650 XP + 200 $PULSE)',
    currency: 'XP',
    xpAmount: 1500,
    bonusXp: 150,
    pulseAmount: 200,
    priceEur: 12.99,
    badgeLabel: '+10% BONUS XP',
    description: '1.500 XP base + 150 XP bonus + 200 $PULSE accreditati istantaneamente.',
    highlighted: true
  },
  {
    id: 'pulse-pack-500',
    title: 'Bounty & Ads Vault (500 $PULSE + 250 XP)',
    currency: 'PULSE',
    xpAmount: 250,
    bonusXp: 0,
    pulseAmount: 500,
    priceEur: 19.99,
    badgeLabel: 'BOUNTY & ADS',
    description: '500 $PULSE per riscattare Badge Bounty esclusivi o finanziare campagne ADS + 250 XP.'
  },
  {
    id: 'xp-pack-5000',
    title: 'Architect Core Pack (5.750 XP + 750 $PULSE)',
    currency: 'XP',
    xpAmount: 5000,
    bonusXp: 750,
    pulseAmount: 750,
    priceEur: 34.99,
    badgeLabel: '+15% BONUS XP',
    description: '5.000 XP base + 750 XP bonus + 750 $PULSE con ricevuta verificabile nel ledger.'
  },
  {
    id: 'xp-pack-15000',
    title: 'S-Tier Sovereign Pack (18.000 XP + 2.500 $PULSE)',
    currency: 'XP',
    xpAmount: 15000,
    bonusXp: 3000,
    pulseAmount: 2500,
    priceEur: 89.0,
    badgeLabel: '+20% BONUS XP',
    description: '15.000 XP base + 3.000 XP bonus + 2.500 $PULSE per S-Tier, Bounty e ADS.'
  }
]

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

let isGamificationReady = false

export async function ensureDkpGamificationSchema(db: any): Promise<void> {
  if (!db || isGamificationReady) return

  // 1. Tabella wallet (saldo XP + $PULSE persistente)
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS wallet (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      xp_balance INTEGER NOT NULL DEFAULT 0,
      earned_xp INTEGER NOT NULL DEFAULT 0,
      purchased_xp INTEGER NOT NULL DEFAULT 0,
      pulse_balance INTEGER NOT NULL DEFAULT 0,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `)

  // Migrazione colonne retrocompatibili su wallet e users
  await db.execute(sql`
    ALTER TABLE wallet
      ADD COLUMN IF NOT EXISTS pulse_balance INTEGER NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS earned_xp INTEGER NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS purchased_xp INTEGER NOT NULL DEFAULT 0;
  `).catch(() => null)

  await db.execute(sql`
    ALTER TABLE users
      ADD COLUMN IF NOT EXISTS pulse_balance INTEGER NOT NULL DEFAULT 0;
  `).catch(() => null)

  // 2. Tabella badges (4 colori DKP: emerald, cyan, violet, amber)
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS badges (
      id SERIAL PRIMARY KEY,
      slug VARCHAR(120) UNIQUE NOT NULL,
      name VARCHAR(120) NOT NULL,
      description TEXT NOT NULL,
      icon_svg TEXT NOT NULL DEFAULT '🛡️',
      color_tone VARCHAR(24) NOT NULL DEFAULT 'emerald',
      trigger_rule VARCHAR(64) NOT NULL DEFAULT 'MANUAL',
      is_unique BOOLEAN NOT NULL DEFAULT FALSE,
      serial_number INTEGER,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `)

  // 3. Tabella user_badges
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS user_badges (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      badge_id INTEGER NOT NULL REFERENCES badges(id) ON DELETE CASCADE,
      awarded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      is_unique BOOLEAN NOT NULL DEFAULT FALSE,
      reason TEXT,
      UNIQUE(user_id, badge_id)
    );
  `)

  // 4. Tabella quests (pubbliche e segrete)
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS quests (
      id SERIAL PRIMARY KEY,
      slug VARCHAR(120) UNIQUE NOT NULL,
      title VARCHAR(180) NOT NULL,
      description TEXT NOT NULL,
      xp_reward INTEGER NOT NULL DEFAULT 50,
      badge_slug VARCHAR(120),
      quest_type VARCHAR(32) NOT NULL DEFAULT 'standard',
      secret_code VARCHAR(120),
      action_url VARCHAR(255),
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `)

  // 5. Tabella user_quests
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS user_quests (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      quest_id INTEGER NOT NULL REFERENCES quests(id) ON DELETE CASCADE,
      completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      xp_awarded INTEGER NOT NULL DEFAULT 0,
      UNIQUE(user_id, quest_id)
    );
  `)

  // 6. Tabella dkp_reward_items (Catalogo Store riscattabile con $PULSE/XP; separata da dkp_bounties EUR/XP)
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS dkp_reward_items (
      id SERIAL PRIMARY KEY,
      slug VARCHAR(120) UNIQUE NOT NULL,
      title VARCHAR(180) NOT NULL,
      description TEXT NOT NULL,
      cost_amount INTEGER NOT NULL DEFAULT 100,
      currency VARCHAR(16) NOT NULL DEFAULT 'PULSE',
      badge_slug VARCHAR(120),
      icon_svg TEXT NOT NULL DEFAULT '🏆',
      color_tone VARCHAR(24) NOT NULL DEFAULT 'amber',
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `)

  // 7. Tabella user_bounties (storico riscatti premi da dkp_reward_items)
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS user_bounties (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      bounty_id INTEGER NOT NULL REFERENCES dkp_reward_items(id) ON DELETE CASCADE,
      cost_paid INTEGER NOT NULL DEFAULT 0,
      currency VARCHAR(16) NOT NULL DEFAULT 'PULSE',
      redeemed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(user_id, bounty_id)
    );
  `)

  // 8. Tabella user_streaks
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS user_streaks (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      current_streak INTEGER NOT NULL DEFAULT 0,
      longest_streak INTEGER NOT NULL DEFAULT 0,
      last_active_date DATE,
      milestone_7_claimed BOOLEAN NOT NULL DEFAULT FALSE,
      milestone_30_claimed BOOLEAN NOT NULL DEFAULT FALSE,
      milestone_100_claimed BOOLEAN NOT NULL DEFAULT FALSE,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `)

  // Estensione retrocompatibile di xp_transactions
  await db.execute(sql`
    ALTER TABLE xp_transactions
      ADD COLUMN IF NOT EXISTS source_type VARCHAR(32) DEFAULT 'earned',
      ADD COLUMN IF NOT EXISTS currency VARCHAR(16) DEFAULT 'XP',
      ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();
  `).catch(() => null)

  await seedCoreGamificationData(db)
  isGamificationReady = true
}

export async function seedCoreGamificationData(db: any): Promise<void> {
  const coreBadges = [
    {
      slug: 'first-commit',
      name: 'First Kernel Commit',
      description: 'Assegnato alla pubblicazione del primo post o thread tecnico originale nella community.',
      iconSvg: '🚀',
      colorTone: 'emerald',
      triggerRule: 'FIRST_POST',
      isUnique: false
    },
    {
      slug: 'loyal-member',
      name: 'Loyal Member',
      description: 'Riconoscimento ufficiale per 30 giorni consecutivi di attività tecnica verificata.',
      iconSvg: '🔥',
      colorTone: 'cyan',
      triggerRule: 'STREAK_30',
      isUnique: false
    },
    {
      slug: 'dkp-veteran',
      name: 'DKP Veteran',
      description: 'Badge leggendario per 100 giorni consecutivi di contributo attivo nell’ecosistema DKP.',
      iconSvg: '👑',
      colorTone: 'amber',
      triggerRule: 'STREAK_100',
      isUnique: false
    },
    {
      slug: 'explorer',
      name: 'Explorer',
      description: 'Ha decifrato la Secret Quest nascosta nel kernel del Footer di DevKernelPulse.',
      iconSvg: '🧭',
      colorTone: 'cyan',
      triggerRule: 'SECRET_FOOTER',
      isUnique: false
    },
    {
      slug: 'bug-hunter',
      name: 'Bug Hunter',
      description: 'Ha segnalato un Bug Report verificato contribuendo alla sicurezza del Kernel Pure SQL.',
      iconSvg: '🛡️',
      colorTone: 'violet',
      triggerRule: 'BUG_REPORT',
      isUnique: false
    },
    {
      slug: 'sentinel-guardian',
      name: 'Sentinel Guardian',
      description: 'Riscattato nel Bounty Store: certifica il supporto attivo alla rete di sicurezza Sentinel.',
      iconSvg: '🛡️',
      colorTone: 'violet',
      triggerRule: 'BOUNTY_REWARD',
      isUnique: false
    },
    {
      slug: 'vault-master',
      name: 'Vault Master',
      description: 'Riscattato nel Bounty Store: sigillo permanente per architetti della notarizzazione SHA-256.',
      iconSvg: '🔐',
      colorTone: 'emerald',
      triggerRule: 'BOUNTY_REWARD',
      isUnique: false
    },
    {
      slug: 'kernel-patron',
      name: 'Kernel Patron',
      description: 'Riscattato nel Bounty Store: badge Oro permanente per i sostenitori ufficiali del Kernel.',
      iconSvg: '👑',
      colorTone: 'amber',
      triggerRule: 'BOUNTY_REWARD',
      isUnique: false
    },
    {
      slug: 'pulse-architect',
      name: 'Pulse Architect',
      description: 'Riscattato con XP nel Bounty Store: status pubblico da System Architect.',
      iconSvg: '⚡',
      colorTone: 'cyan',
      triggerRule: 'BOUNTY_REWARD',
      isUnique: false
    },
    {
      slug: 'api-grinder',
      name: 'API Grinder',
      description: 'Ha sbloccato il suo primo API Key Dev Boost giocando nell’economia $PULSE di DKP.',
      iconSvg: '🔑',
      colorTone: 'cyan',
      triggerRule: 'BOUNTY_REWARD',
      isUnique: false
    },
    {
      slug: 'pro-grinder',
      name: 'Pro Grinder',
      description: 'Ha guadagnato 30 giorni di API Key PRO esclusivamente tramite contributi e $PULSE.',
      iconSvg: '🚀',
      colorTone: 'emerald',
      triggerRule: 'BOUNTY_REWARD',
      isUnique: false
    },
    {
      slug: 'season-architect',
      name: 'Season Architect',
      description: 'Ha conquistato il Season Pass PRO da 90 giorni nell’arena Bounties DKP.',
      iconSvg: '⚡',
      colorTone: 'violet',
      triggerRule: 'BOUNTY_REWARD',
      isUnique: false
    },
    {
      slug: 'kernel-sovereign',
      name: 'Kernel Sovereign',
      description: 'Ha sbloccato il tier Enterprise Sandbox con $PULSE: elite assoluta dell’ecosistema DKP.',
      iconSvg: '👑',
      colorTone: 'amber',
      triggerRule: 'BOUNTY_REWARD',
      isUnique: false
    }
  ]

  for (const b of coreBadges) {
    await db.execute(sql`
      INSERT INTO badges (slug, name, description, icon_svg, color_tone, trigger_rule, is_unique)
      VALUES (${b.slug}, ${b.name}, ${b.description}, ${b.iconSvg}, ${b.colorTone}, ${b.triggerRule}, ${b.isUnique})
      ON CONFLICT (slug) DO NOTHING;
    `).catch(() => null)
  }

  const defaultFooterQuestCode =
    process.env.DKP_FOOTER_QUEST_CODE || ['DKP', 'VAULT', '2026', 'GENESIS'].join('-')

  const defaultQuests = [
    {
      slug: 'secret-footer-quest',
      title: '[Secret Quest] Trova la stringa segreta nel footer',
      description: 'Esplora la barra inferiore del Footer di DevKernelPulse, individua la chiave crittografica nascosta e inseriscila qui per sbloccare +50 XP e il Badge Explorer.',
      xpReward: 50,
      badgeSlug: 'explorer',
      questType: 'secret',
      secretCode: defaultFooterQuestCode,
      actionUrl: '#footer-secret-quest'
    },
    {
      slug: 'quest-first-thread',
      title: 'Pubblica un Thread Tecnico nei Nodi',
      description: 'Apri una nuova discussione tecnica originale in uno dei 10 Macro-Nodi di DKP Talks.',
      xpReward: 50,
      badgeSlug: 'first-commit',
      questType: 'standard',
      secretCode: null,
      actionUrl: '/nodes'
    },
    {
      slug: 'quest-notarize-vault',
      title: 'Notarizza Codice nel Blockchain Vault',
      description: 'Certifica uno snippet di codice con impronta SHA-256 nel Proof of Code Vault.',
      xpReward: 100,
      badgeSlug: null,
      questType: 'standard',
      secretCode: null,
      actionUrl: '/tools/proof-of-code'
    },
    {
      slug: 'quest-streak-7',
      title: 'Costanza Kernel: 7 Giorni Consecutivi',
      description: 'Mantieni uno streak attivo di almeno 7 giorni consecutivi di contributi su DevKernelPulse.',
      xpReward: 100,
      badgeSlug: null,
      questType: 'standard',
      secretCode: null,
      actionUrl: '/user/dashboard?tab=gamification'
    }
  ]

  for (const q of defaultQuests) {
    await db.execute(sql`
      INSERT INTO quests (slug, title, description, xp_reward, badge_slug, quest_type, secret_code, action_url, is_active)
      VALUES (${q.slug}, ${q.title}, ${q.description}, ${q.xpReward}, ${q.badgeSlug}, ${q.questType}, ${q.secretCode}, ${q.actionUrl}, TRUE)
      ON CONFLICT (slug) DO NOTHING;
    `).catch(() => null)
  }

  const defaultBounties = [
    {
      slug: 'bounty-sentinel-guardian',
      title: 'Badge Sentinel Guardian (Violet)',
      description: 'Sblocca permanentemente il badge Violet "Sentinel Guardian" sul tuo profilo pubblico e accanto ai tuoi commenti.',
      costAmount: 150,
      currency: 'PULSE',
      badgeSlug: 'sentinel-guardian',
      iconSvg: '🛡️',
      colorTone: 'violet'
    },
    {
      slug: 'bounty-vault-master',
      title: 'Badge Vault Master (Emerald)',
      description: 'Sigillo crittografico Emerald permanente visibile nella tua scheda profilo e nei thread tecnici.',
      costAmount: 250,
      currency: 'PULSE',
      badgeSlug: 'vault-master',
      iconSvg: '🔐',
      colorTone: 'emerald'
    },
    {
      slug: 'bounty-kernel-patron',
      title: 'Badge Kernel Patron (Oro)',
      description: 'Badge Oro esclusivo che attesta il tuo ruolo di Patron ufficiale dell’ecosistema DevKernelPulse.',
      costAmount: 500,
      currency: 'PULSE',
      badgeSlug: 'kernel-patron',
      iconSvg: '👑',
      colorTone: 'amber'
    },
    {
      slug: 'bounty-pulse-architect',
      title: 'Badge Pulse Architect (Cyan • Riscatto XP)',
      description: 'Converti 600 XP del tuo saldo in un badge Cyan permanente sul tuo profilo developer.',
      costAmount: 600,
      currency: 'XP',
      badgeSlug: 'pulse-architect',
      iconSvg: '⚡',
      colorTone: 'cyan'
    }
  ]

  for (const b of defaultBounties) {
    await db.execute(sql`
      INSERT INTO dkp_reward_items (slug, title, description, cost_amount, currency, badge_slug, icon_svg, color_tone, is_active)
      VALUES (${b.slug}, ${b.title}, ${b.description}, ${b.costAmount}, ${b.currency}, ${b.badgeSlug}, ${b.iconSvg}, ${b.colorTone}, TRUE)
      ON CONFLICT (slug) DO NOTHING;
    `).catch(() => null)
  }
}

/**
 * Inizializza la riga wallet SOLO se non esiste (senza sovrascrivere mai spese precedenti con GREATEST!)
 * e mantiene users.xp / users.pulse_balance allineati a wallet.
 */
export async function ensureUserWallet(db: any, userId: number) {
  await ensureDkpGamificationSchema(db)
  const uRes = await db.execute(sql`
    SELECT id, COALESCE(xp, 0) AS xp, COALESCE(pulse_balance, 0) AS pulse_balance
    FROM users
    WHERE id = ${userId}
    LIMIT 1;
  `)
  const user = extractRows(uRes)[0]
  if (!user) return null

  const baseXp = Number(user.xp || 0)
  const basePulse = Number(user.pulse_balance || 0)

  await db.execute(sql`
    INSERT INTO wallet (user_id, xp_balance, earned_xp, purchased_xp, pulse_balance, updated_at)
    VALUES (${userId}, ${baseXp}, ${baseXp}, 0, ${basePulse}, NOW())
    ON CONFLICT (user_id) DO NOTHING;
  `)

  const wRes = await db.execute(sql`SELECT * FROM wallet WHERE user_id = ${userId} LIMIT 1;`)
  const walletRow = extractRows(wRes)[0]

  // Allinea users ai valori autorevoli di wallet (così F5/refresh legge sempre lo stesso numero)
  if (walletRow) {
    const authXp = Number(walletRow.xp_balance || 0)
    const authPulse = Number(walletRow.pulse_balance || 0)
    if (authXp !== baseXp || authPulse !== basePulse) {
      await db.execute(sql`
        UPDATE users
        SET xp = ${authXp}, pulse_balance = ${authPulse}
        WHERE id = ${userId};
      `).catch(() => null)
    }
  }

  return walletRow
}

export async function grantUserXp(
  db: any,
  params: {
    userId: number
    points: number
    action: string
    sourceType?: 'earned' | 'purchased' | 'quest' | 'streak' | 'admin' | 'bounty'
    trackStreak?: boolean
    pulseDelta?: number
  }
) {
  await ensureDkpGamificationSchema(db)
  const { userId, points, action, sourceType = 'earned', trackStreak = true, pulseDelta = 0 } = params
  const delta = Math.trunc(Number(points || 0))
  const pDelta = Math.trunc(Number(pulseDelta || 0))
  if (!userId || (delta === 0 && pDelta === 0)) return ensureUserWallet(db, userId)

  await ensureUserWallet(db, userId)

  const isPurchased = sourceType === 'purchased'
  const earnedDelta = !isPurchased && delta > 0 ? delta : 0
  const purchasedDelta = isPurchased && delta > 0 ? delta : 0

  const updRes = await db.execute(sql`
    UPDATE wallet
    SET
      xp_balance = GREATEST(0, xp_balance + ${delta}),
      earned_xp = GREATEST(0, earned_xp + ${earnedDelta}),
      purchased_xp = GREATEST(0, purchased_xp + ${purchasedDelta}),
      pulse_balance = GREATEST(0, pulse_balance + ${pDelta}),
      updated_at = NOW()
    WHERE user_id = ${userId}
    RETURNING *;
  `)

  const updated = extractRows(updRes)[0]
  if (updated) {
    await db.execute(sql`
      UPDATE users
      SET
        xp = ${Number(updated.xp_balance || 0)},
        pulse_balance = ${Number(updated.pulse_balance || 0)}
      WHERE id = ${userId};
    `)
  }

  if (delta !== 0) {
    await db.execute(sql`
      INSERT INTO xp_transactions (user_id, action, points, source_type, currency)
      VALUES (${userId}, ${action}, ${delta}, ${sourceType}, 'XP');
    `).catch(async () => {
      await db.execute(sql`
        INSERT INTO xp_transactions (user_id, action, points)
        VALUES (${userId}, ${action}, ${delta});
      `)
    })
  }

  if (pDelta !== 0) {
    await db.execute(sql`
      INSERT INTO xp_transactions (user_id, action, points, source_type, currency)
      VALUES (${userId}, ${action}, ${pDelta}, ${sourceType}, 'PULSE');
    `).catch(async () => {
      await db.execute(sql`
        INSERT INTO xp_transactions (user_id, action, points)
        VALUES (${userId}, ${`${action} (${pDelta >= 0 ? '+' : ''}${pDelta} $PULSE)`}, ${pDelta});
      `)
    })
  }

  if (trackStreak && delta > 0 && !isPurchased) {
    await recordUserDailyActivity(db, userId).catch(() => null)
  }

  return updated
}

export async function redeemBountyReward(
  db: any,
  params: {
    userId: number
    bountyId: number
  }
) {
  await ensureDkpGamificationSchema(db)
  const { userId, bountyId } = params

  const bRes = await db.execute(sql`
    SELECT * FROM dkp_reward_items WHERE id = ${bountyId} AND is_active = TRUE LIMIT 1;
  `)
  const bounty = extractRows(bRes)[0]
  if (!bounty) {
    return { ok: false, statusCode: 404, message: 'Premio Bounty non trovato o non attivo.' }
  }

  await ensureUserWallet(db, userId)

  const cost = Math.max(1, Number(bounty.cost_amount || 0))
  const currency = String(bounty.currency || 'PULSE').toUpperCase() === 'XP' ? 'XP' : 'PULSE'

  // 1. Prenotazione atomica anti-TOCTOU prima della decurtazione (compatibile neon-http)
  const reserveRes = await db.execute(sql`
    INSERT INTO user_bounties (user_id, bounty_id, cost_paid, currency, redeemed_at)
    VALUES (${userId}, ${bountyId}, ${cost}, ${currency}, NOW())
    ON CONFLICT (user_id, bounty_id) DO NOTHING
    RETURNING id;
  `)
  const reserved = extractRows(reserveRes)[0]
  if (!reserved?.id) {
    return { ok: false, statusCode: 409, message: 'Hai già riscattato questo premio Bounty!' }
  }
  const reservedId = Number(reserved.id)

  // 2. Decurtazione atomica SQL con guardia anti-saldo negativo e rollback prenotazione se fallisce
  let updatedWallet: any = null
  try {
    const deductRes = currency === 'PULSE'
      ? await db.execute(sql`
          UPDATE wallet
          SET pulse_balance = pulse_balance - ${cost}, updated_at = NOW()
          WHERE user_id = ${userId} AND pulse_balance >= ${cost}
          RETURNING xp_balance, earned_xp, purchased_xp, pulse_balance;
        `)
      : await db.execute(sql`
          UPDATE wallet
          SET xp_balance = xp_balance - ${cost}, updated_at = NOW()
          WHERE user_id = ${userId} AND xp_balance >= ${cost}
          RETURNING xp_balance, earned_xp, purchased_xp, pulse_balance;
        `)
    updatedWallet = extractRows(deductRes)[0]
  } catch (deductErr) {
    await db.execute(sql`DELETE FROM user_bounties WHERE id = ${reservedId};`).catch(() => null)
    throw deductErr
  }

  if (!updatedWallet) {
    await db.execute(sql`DELETE FROM user_bounties WHERE id = ${reservedId};`).catch(() => null)
    return {
      ok: false,
      statusCode: 400,
      message: `Saldo ${currency === 'PULSE' ? '$PULSE' : 'XP'} insufficiente (richiesti ${cost} ${currency === 'PULSE' ? '$PULSE' : 'XP'}).`
    }
  }

  // 3. Sincronizzazione immediata tabella users (garantisce persistenza dopo F5/refresh)
  await db.execute(sql`
    UPDATE users
    SET
      xp = ${Number(updatedWallet.xp_balance || 0)},
      pulse_balance = ${Number(updatedWallet.pulse_balance || 0)}
    WHERE id = ${userId};
  `)

  // Registra transazione negativa nel ledger
  const txLabel = `[BOUNTY] Riscatto "${bounty.title}" (-${cost} ${currency === 'PULSE' ? '$PULSE' : 'XP'})`
  await db.execute(sql`
    INSERT INTO xp_transactions (user_id, action, points, source_type, currency)
    VALUES (${userId}, ${txLabel}, ${-cost}, 'bounty', ${currency});
  `).catch(async () => {
    await db.execute(sql`
      INSERT INTO xp_transactions (user_id, action, points)
      VALUES (${userId}, ${txLabel}, ${-cost});
    `)
  })

  // Assegna permanentemente il Badge al profilo utente
  let unlockedBadge: string | null = null
  if (bounty.badge_slug) {
    const badgeRes = await grantUserBadge(db, {
      userId,
      badgeSlugOrId: String(bounty.badge_slug),
      reason: `Riscattato nel Bounty Store: ${bounty.title}`
    })
    unlockedBadge = badgeRes.badgeName || String(bounty.badge_slug)
  }

  return {
    ok: true,
    statusCode: 200,
    message: unlockedBadge
      ? `Premio "${bounty.title}" riscattato! Scalati ${cost} ${currency === 'PULSE' ? '$PULSE' : 'XP'} e assegnato permanentemente il Badge "${unlockedBadge}".`
      : `Premio "${bounty.title}" riscattato! Scalati ${cost} ${currency === 'PULSE' ? '$PULSE' : 'XP'}.`,
    wallet: {
      xpBalance: Number(updatedWallet.xp_balance || 0),
      earnedXp: Number(updatedWallet.earned_xp || 0),
      purchasedXp: Number(updatedWallet.purchased_xp || 0),
      pulseBalance: Number(updatedWallet.pulse_balance || 0)
    },
    unlockedBadge
  }
}

export async function grantUserBadge(
  db: any,
  params: {
    userId: number
    badgeSlugOrId: string | number
    reason?: string
  }
) {
  await ensureDkpGamificationSchema(db)
  const { userId, badgeSlugOrId, reason = 'Assegnato dal sistema DKP' } = params

  const bRes = typeof badgeSlugOrId === 'number'
    ? await db.execute(sql`SELECT * FROM badges WHERE id = ${badgeSlugOrId} LIMIT 1;`)
    : await db.execute(sql`SELECT * FROM badges WHERE slug = ${String(badgeSlugOrId)} LIMIT 1;`)

  const badge = extractRows(bRes)[0]
  if (!badge) return { awarded: false, message: 'Badge non trovato.' }

  if (badge.is_unique) {
    const ownerRes = await db.execute(sql`
      SELECT user_id FROM user_badges WHERE badge_id = ${Number(badge.id)} LIMIT 1;
    `)
    if (extractRows(ownerRes).length > 0) {
      return { awarded: false, message: `Il badge unico "${badge.name}" è già stato assegnato.` }
    }
  }

  const insRes = await db.execute(sql`
    INSERT INTO user_badges (user_id, badge_id, awarded_at, is_unique, reason)
    VALUES (${userId}, ${Number(badge.id)}, NOW(), ${Boolean(badge.is_unique)}, ${reason})
    ON CONFLICT (user_id, badge_id) DO NOTHING
    RETURNING id;
  `)

  // Sincronizza sempre nella colonna JSONB users.badges per retrocompatibilità totale
  await db.execute(sql`
    UPDATE users
    SET badges = CASE
      WHEN COALESCE(badges, '[]'::jsonb) @> ${JSON.stringify([badge.name])}::jsonb
        THEN COALESCE(badges, '[]'::jsonb)
      ELSE COALESCE(badges, '[]'::jsonb) || ${JSON.stringify([badge.name])}::jsonb
    END
    WHERE id = ${userId};
  `).catch(() => null)

  if (extractRows(insRes).length === 0) {
    return {
      awarded: false,
      badgeName: String(badge.name),
      message: `L'utente possiede già il badge "${badge.name}".`
    }
  }

  return {
    awarded: true,
    badgeName: String(badge.name),
    colorTone: String(badge.color_tone)
  }
}

export async function seedFoundingMemberBadges(db: any) {
  await ensureDkpGamificationSchema(db)

  for (let i = 1; i <= 100; i++) {
    const numStr = String(i).padStart(3, '0')
    const slug = `founding-member-${numStr}`
    const name = `Founding Member #${numStr}`
    const desc = `Edizione limitata #${numStr}/100: uno dei primi 100 contributori storici di DevKernelPulse. Permanente e non trasferibile.`

    await db.execute(sql`
      INSERT INTO badges (slug, name, description, icon_svg, color_tone, trigger_rule, is_unique, serial_number)
      VALUES (${slug}, ${name}, ${desc}, '👑', 'amber', 'FOUNDING_MEMBER', TRUE, ${i})
      ON CONFLICT (slug) DO NOTHING;
    `).catch(() => null)
  }

  const usersRes = await db.execute(sql`
    SELECT id, username
    FROM users
    WHERE COALESCE(is_bot, FALSE) = FALSE
    ORDER BY id ASC
    LIMIT 100;
  `)
  const first100 = extractRows(usersRes)

  let newlyAwarded = 0
  for (let idx = 0; idx < first100.length; idx++) {
    const numStr = String(idx + 1).padStart(3, '0')
    const res = await grantUserBadge(db, {
      userId: Number(first100[idx].id),
      badgeSlugOrId: `founding-member-${numStr}`,
      reason: `Primo centinaio di contributori storici DKP (#${numStr}/100)`
    })
    if (res.awarded) newlyAwarded++
  }

  return {
    totalGenerated: 100,
    eligibleUsers: first100.length,
    newlyAwarded
  }
}

export async function recordUserDailyActivity(db: any, userId: number) {
  await ensureDkpGamificationSchema(db)
  if (!userId) return null

  const res = await db.execute(sql`
    SELECT
      current_streak,
      longest_streak,
      last_active_date::text AS last_active_date,
      milestone_7_claimed,
      milestone_30_claimed,
      milestone_100_claimed
    FROM user_streaks
    WHERE user_id = ${userId}
    LIMIT 1;
  `)
  const row = extractRows(res)[0]

  const today = new Date().toISOString().slice(0, 10)
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10)

  let currentStreak = 1
  let longestStreak = 1
  let m7 = Boolean(row?.milestone_7_claimed)
  let m30 = Boolean(row?.milestone_30_claimed)
  let m100 = Boolean(row?.milestone_100_claimed)

  if (row) {
    if (row.last_active_date === today) {
      currentStreak = Math.max(1, Number(row.current_streak || 1))
    } else if (row.last_active_date === yesterday) {
      currentStreak = Number(row.current_streak || 0) + 1
    } else {
      currentStreak = 1
    }
    longestStreak = Math.max(Number(row.longest_streak || 0), currentStreak)
  }

  if (currentStreak >= 7 && !m7) {
    m7 = true
    await grantUserXp(db, {
      userId,
      points: XP_RULES_V2.STREAK_7_DAYS,
      action: 'Streak 7 Giorni Consecutivi (+150 XP)',
      sourceType: 'streak',
      trackStreak: false
    })
  }

  if (currentStreak >= 30 && !m30) {
    m30 = true
    await grantUserBadge(db, {
      userId,
      badgeSlugOrId: 'loyal-member',
      reason: '30 giorni consecutivi di attività verificata'
    })
  }

  if (currentStreak >= 100 && !m100) {
    m100 = true
    await grantUserBadge(db, {
      userId,
      badgeSlugOrId: 'dkp-veteran',
      reason: '100 giorni consecutivi di attività verificata'
    })
  }

  await db.execute(sql`
    INSERT INTO user_streaks (
      user_id, current_streak, longest_streak, last_active_date,
      milestone_7_claimed, milestone_30_claimed, milestone_100_claimed, updated_at
    )
    VALUES (
      ${userId}, ${currentStreak}, ${longestStreak}, ${today}::date,
      ${m7}, ${m30}, ${m100}, NOW()
    )
    ON CONFLICT (user_id) DO UPDATE SET
      current_streak = ${currentStreak},
      longest_streak = ${longestStreak},
      last_active_date = ${today}::date,
      milestone_7_claimed = ${m7},
      milestone_30_claimed = ${m30},
      milestone_100_claimed = ${m100},
      updated_at = NOW();
  `)

  return { currentStreak, longestStreak }
}

export async function processDailyStreaksCron(db: any) {
  await ensureDkpGamificationSchema(db)
  const today = new Date().toISOString().slice(0, 10)
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10)

  const resetRes = await db.execute(sql`
    UPDATE user_streaks
    SET current_streak = 0, updated_at = NOW()
    WHERE current_streak > 0
      AND last_active_date < ${yesterday}::date
    RETURNING user_id;
  `)

  const activeRes = await db.execute(sql`
    SELECT user_id, current_streak, milestone_7_claimed, milestone_30_claimed, milestone_100_claimed
    FROM user_streaks
    WHERE current_streak >= 7;
  `)

  let rewardsGranted = 0
  for (const row of extractRows(activeRes)) {
    const uid = Number(row.user_id)
    const st = Number(row.current_streak)
    if (st >= 7 && !row.milestone_7_claimed) {
      await grantUserXp(db, {
        userId: uid,
        points: XP_RULES_V2.STREAK_7_DAYS,
        action: 'Streak 7 Giorni Consecutivi (+150 XP)',
        sourceType: 'streak',
        trackStreak: false
      })
      await db.execute(sql`UPDATE user_streaks SET milestone_7_claimed = TRUE WHERE user_id = ${uid};`)
      rewardsGranted++
    }
    if (st >= 30 && !row.milestone_30_claimed) {
      await grantUserBadge(db, {
        userId: uid,
        badgeSlugOrId: 'loyal-member',
        reason: '30 giorni consecutivi di attività verificata'
      })
      await db.execute(sql`UPDATE user_streaks SET milestone_30_claimed = TRUE WHERE user_id = ${uid};`)
      rewardsGranted++
    }
    if (st >= 100 && !row.milestone_100_claimed) {
      await grantUserBadge(db, {
        userId: uid,
        badgeSlugOrId: 'dkp-veteran',
        reason: '100 giorni consecutivi di attività verificata'
      })
      await db.execute(sql`UPDATE user_streaks SET milestone_100_claimed = TRUE WHERE user_id = ${uid};`)
      rewardsGranted++
    }
  }

  return {
    date: today,
    streaksReset: extractRows(resetRes).length,
    rewardsGranted
  }
}