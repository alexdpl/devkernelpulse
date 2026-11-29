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
  xpAmount: number
  bonusXp: number
  priceEur: number
  badgeLabel: string
  description: string
  highlighted?: boolean
}

export const XP_PACKS_CATALOG: XpShopPack[] = [
  {
    id: 'xp-pack-500',
    title: 'Starter Kernel Pack (500 XP)',
    xpAmount: 500,
    bonusXp: 0,
    priceEur: 4.99,
    badgeLabel: 'XP STARTER',
    description: 'Accredito immediato di 500 XP sul tuo Wallet Pure SQL per boost di livello e reputazione.'
  },
  {
    id: 'xp-pack-1500',
    title: 'Builder Surge Pack (1.650 XP)',
    xpAmount: 1500,
    bonusXp: 150,
    priceEur: 12.99,
    badgeLabel: '+10% BONUS XP',
    description: '1.500 XP base + 150 XP bonus accreditati istantaneamente sul tuo Wallet DKP.',
    highlighted: true
  },
  {
    id: 'xp-pack-5000',
    title: 'Architect Core Pack (5.750 XP)',
    xpAmount: 5000,
    bonusXp: 750,
    priceEur: 34.99,
    badgeLabel: '+15% BONUS XP',
    description: '5.000 XP base + 750 XP bonus per scalare rapidamente verso Pulse Architect e S-Tier.'
  },
  {
    id: 'xp-pack-15000',
    title: 'S-Tier Sovereign Pack (18.000 XP)',
    xpAmount: 15000,
    bonusXp: 3000,
    priceEur: 89.0,
    badgeLabel: '+20% BONUS XP',
    description: '15.000 XP base + 3.000 XP bonus con ricevuta verificabile nel registro transazioni.'
  }
]

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

let isGamificationReady = false

export async function ensureDkpGamificationSchema(db: any): Promise<void> {
  if (!db || isGamificationReady) return

  // 1. Tabella wallet (saldo XP, guadagnati vs acquistati)
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS wallet (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      xp_balance INTEGER NOT NULL DEFAULT 0,
      earned_xp INTEGER NOT NULL DEFAULT 0,
      purchased_xp INTEGER NOT NULL DEFAULT 0,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `)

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

  // 6. Tabella user_streaks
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

  // Estensione retrocompatibile di xp_transactions per distinguere earned vs purchased
  await db.execute(sql`
    ALTER TABLE xp_transactions
      ADD COLUMN IF NOT EXISTS source_type VARCHAR(32) DEFAULT 'earned',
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
      slug: 'top-debater',
      name: 'Top Debater',
      description: 'Raggiunti 500 XP attraverso discussioni tecniche e risposte utili nei Nodi.',
      iconSvg: '💬',
      colorTone: 'emerald',
      triggerRule: 'XP_500',
      isUnique: false
    },
    {
      slug: 'node-architect',
      name: 'Node Architect',
      description: 'Raggiunti 1.500 XP nell’ecosistema DevKernelPulse.',
      iconSvg: '⚡',
      colorTone: 'violet',
      triggerRule: 'XP_1500',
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
}

export async function ensureUserWallet(db: any, userId: number) {
  await ensureDkpGamificationSchema(db)
  const uRes = await db.execute(sql`SELECT id, COALESCE(xp, 0) AS xp FROM users WHERE id = ${userId} LIMIT 1;`)
  const user = extractRows(uRes)[0]
  if (!user) return null

  const baseXp = Number(user.xp || 0)
  await db.execute(sql`
    INSERT INTO wallet (user_id, xp_balance, earned_xp, purchased_xp, updated_at)
    VALUES (${userId}, ${baseXp}, ${baseXp}, 0, NOW())
    ON CONFLICT (user_id) DO UPDATE SET
      xp_balance = GREATEST(wallet.xp_balance, ${baseXp}),
      updated_at = NOW();
  `)

  const wRes = await db.execute(sql`SELECT * FROM wallet WHERE user_id = ${userId} LIMIT 1;`)
  return extractRows(wRes)[0]
}

export async function grantUserXp(
  db: any,
  params: {
    userId: number
    points: number
    action: string
    sourceType?: 'earned' | 'purchased' | 'quest' | 'streak' | 'admin'
    trackStreak?: boolean
  }
) {
  await ensureDkpGamificationSchema(db)
  const { userId, points, action, sourceType = 'earned', trackStreak = true } = params
  const delta = Math.trunc(Number(points || 0))
  if (!userId || delta === 0) return null

  await ensureUserWallet(db, userId)

  const isPurchased = sourceType === 'purchased'
  const earnedDelta = !isPurchased && delta > 0 ? delta : 0
  const purchasedDelta = isPurchased && delta > 0 ? delta : 0

  await db.execute(sql`
    UPDATE users
    SET xp = GREATEST(0, COALESCE(xp, 0) + ${delta})
    WHERE id = ${userId};
  `)

  await db.execute(sql`
    UPDATE wallet
    SET
      xp_balance = GREATEST(0, xp_balance + ${delta}),
      earned_xp = GREATEST(0, earned_xp + ${earnedDelta}),
      purchased_xp = GREATEST(0, purchased_xp + ${purchasedDelta}),
      updated_at = NOW()
    WHERE user_id = ${userId};
  `)

  await db.execute(sql`
    INSERT INTO xp_transactions (user_id, action, points, source_type)
    VALUES (${userId}, ${action}, ${delta}, ${sourceType});
  `).catch(async () => {
    await db.execute(sql`
      INSERT INTO xp_transactions (user_id, action, points)
      VALUES (${userId}, ${action}, ${delta});
    `)
  })

  if (trackStreak && delta > 0 && !isPurchased) {
    await recordUserDailyActivity(db, userId).catch(() => null)
  }

  const wRes = await db.execute(sql`SELECT * FROM wallet WHERE user_id = ${userId} LIMIT 1;`)
  return extractRows(wRes)[0]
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

  // Se is_unique = true, verifica che non sia già stato assegnato ad alcun utente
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

  if (extractRows(insRes).length === 0) {
    return { awarded: false, message: `L'utente possiede già il badge "${badge.name}".` }
  }

  // Sincronizza anche nella colonna JSONB users.badges per retrocompatibilità totale
  await db.execute(sql`
    UPDATE users
    SET badges = CASE
      WHEN COALESCE(badges, '[]'::jsonb) @> ${JSON.stringify([badge.name])}::jsonb
        THEN COALESCE(badges, '[]'::jsonb)
      ELSE COALESCE(badges, '[]'::jsonb) || ${JSON.stringify([badge.name])}::jsonb
    END
    WHERE id = ${userId};
  `).catch(() => null)

  return {
    awarded: true,
    badgeName: String(badge.name),
    colorTone: String(badge.color_tone)
  }
}

export async function seedFoundingMemberBadges(db: any) {
  await ensureDkpGamificationSchema(db)

  // 1. Crea i 100 badge unici Founding Member #001 .. #100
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

  // 2. Assegna ai primi 100 utenti registrati (esclusi eventuali bot)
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

  // 7 giorni consecutivi -> +150 XP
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

  // 30 giorni consecutivi -> Badge "Loyal Member"
  if (currentStreak >= 30 && !m30) {
    m30 = true
    await grantUserBadge(db, {
      userId,
      badgeSlugOrId: 'loyal-member',
      reason: '30 giorni consecutivi di attività verificata'
    })
  }

  // 100 giorni consecutivi -> Badge "DKP Veteran"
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