<!-- app/pages/bounties/index.vue -->
<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import DkpAdsWidget from '~/components/ads/DkpAdsWidget.vue'

useDkpSeo({
  title: 'Bounty Board & $PULSE Economy Hub — DevKernelPulse v2.8.0-PURE-SQL-NEXT',
  description: 'Guadagna token $PULSE e XP risolvendo issue open-source, notarizzando audit ed esplorando il Rewards Store ufficiale DKP.',
  canonicalPath: '/bounties'
})

const { currentUser } = useAuthCore()

const isAdmin = computed(
  () => String(currentUser.value?.role || '').toUpperCase() === 'ADMIN'
)

function isGithubUrl(rawUrl?: string | null): boolean {
  if (!rawUrl) return false
  try {
    const parsed = new URL(rawUrl)
    return parsed.protocol === 'https:' && (parsed.hostname === 'github.com' || parsed.hostname.endsWith('.github.com'))
  } catch {
    return false
  }
}

// --- 1. STATO GLOBALE WALLET (SINCRONIZZATO CON DASHBOARD & ADMIN PANEL) ---
const userPulseBalance = ref<number>(Number((currentUser.value as any)?.pulse_balance ?? 0))
const userXpBalance = ref<number>(Number((currentUser.value as any)?.xp ?? 0))
const userBadges = ref<string[]>([])
const isWalletLoading = ref(false)

const showToast = ref(false)
const toastMessage = ref('')
const toastTone = ref<'success' | 'error'>('success')

function triggerToast(msg: string, tone: 'success' | 'error' = 'success') {
  toastMessage.value = msg
  toastTone.value = tone
  showToast.value = true
  setTimeout(() => {
    showToast.value = false
  }, 3800)
}

async function fetchLiveWallet() {
  isWalletLoading.value = true
  try {
    const res: any = await $fetch('/api/user/wallet', {
      query: { _t: Date.now() }
    }).catch(() => null)

    const w = res?.wallet || res?.data
    if (w) {
      userPulseBalance.value = Number(w.pulseBalance ?? w.pulse_balance ?? userPulseBalance.value)
      userXpBalance.value = Number(w.xpBalance ?? w.xp_balance ?? userXpBalance.value)
    }
    if (Array.isArray(res?.badges)) {
      userBadges.value = res.badges.map((b: any) => (typeof b === 'string' ? b : b?.badge_name || b?.name || '')).filter(Boolean)
    }
  } catch {
    // Fallback silenzioso se utente non loggato
  } finally {
    isWalletLoading.value = false
  }
}

// --- 2. LOGICA BOUNTY BOARD (EARNING $PULSE + XP) ---
const { data: response, pending, error: bountyError, refresh: refreshBounties } = await useFetch('/api/bounties', {
  query: { _t: Date.now() }
}).catch(() => ({
  data: ref(null),
  pending: ref(false),
  error: ref(null),
  refresh: async () => {}
}))

const bounties = computed(() => {
  const raw = (response.value as any)?.bounties
  return Array.isArray(raw) ? raw : []
})

const bountyApiFailed = computed(() =>
  Boolean(bountyError.value) || (response.value !== null && (response.value as any)?.success === false)
)

// Filtri Bounty
const selectedDifficulty = ref<'All' | 'Easy' | 'Medium' | 'Hard' | 'Expert'>('All')
const bountySearchQuery = ref('')

const filteredBounties = computed(() => {
  const q = bountySearchQuery.value.trim().toLowerCase()
  return bounties.value.filter((b: any) => {
    const matchesDiff =
      selectedDifficulty.value === 'All' ||
      String(b.difficulty || '').toLowerCase() === selectedDifficulty.value.toLowerCase()

    if (!matchesDiff) return false
    if (!q) return true

    const tagsStr = Array.isArray(b.tags) ? b.tags.join(' ').toLowerCase() : ''
    return (
      String(b.title || '').toLowerCase().includes(q) ||
      String(b.repo_name || '').toLowerCase().includes(q) ||
      tagsStr.includes(q)
    )
  })
})

const claimingId = ref<string | null>(null)
const claimedIds = ref<string[]>([])

watch(
  () => (response.value as any)?.claimedIds,
  (ids) => {
    if (Array.isArray(ids)) {
      claimedIds.value = Array.from(new Set([...claimedIds.value, ...ids.map((x: any) => String(x))]))
    }
  },
  { immediate: true }
)

async function claimBounty(bounty: any) {
  const id = String(bounty.github_issue_id || bounty.id)
  if (claimedIds.value.includes(id)) return

  if (!currentUser.value?.id) {
    triggerToast('Effettua il login per prendere in carico questa bounty.', 'error')
    return
  }

  claimingId.value = id
  try {
    const res: any = await $fetch('/api/bounties/claim', {
      method: 'POST',
      body: {
        bountyId: id,
        repoName: bounty.repo_name,
        title: bounty.title,
        url: isGithubUrl(bounty.url) ? bounty.url : ''
      }
    })

    if (!res?.success) {
      throw new Error(res?.message || 'Richiesta di claim non confermata dal server.')
    }

    if (!claimedIds.value.includes(id)) {
      claimedIds.value.push(id)
    }
    triggerToast(
      `🎯 Bounty "${String(bounty.title).slice(0, 32)}..." presa in carico! Invia la PR su GitHub per la verifica.`
    )
  } catch (err: any) {
    const msg =
      err?.data?.statusMessage ||
      err?.data?.message ||
      err?.message ||
      'Impossibile prendere in carico la bounty in questo momento.'
    triggerToast(msg, 'error')
  } finally {
    claimingId.value = null
  }
}

// --- 3. LOGICA REWARDS STORE (SPENDING $PULSE -> BADGE, BOOST, ADS, DEV TOOLS) ---
const defaultStoreItems = [
  {
    itemId: 'BADGE_PRO',
    name: 'Badge Pro VIP Dorato',
    description: 'Sblocca il badge VIP esclusivo permanente sul tuo profilo pubblico e nei thread.',
    cost: 50,
    icon: '👑',
    category: 'Badge',
    badgeReward: 'Pro VIP'
  },
  {
    itemId: 'COLOR_NEON',
    name: 'Aura Nome Cyan / Emerald Neon',
    description: 'Illumina il tuo handle @username nella leaderboard e nei commenti.',
    cost: 35,
    icon: '💠',
    category: 'Style',
    badgeReward: 'Neon Pioneer'
  },
  {
    itemId: 'BADGE_ARCHITECT',
    name: 'Badge Verified Kernel Architect',
    description: 'Certifica il tuo status di contributore tecnico avanzato su DevKernelPulse.',
    cost: 120,
    icon: '🛡️',
    category: 'Badge',
    badgeReward: 'Kernel Architect'
  },
  {
    itemId: 'BOOST_SHOWCASE',
    name: 'Boost Project Showcase (48h)',
    description: 'Metti in evidenza il tuo articolo Blog o thread Node nella homepage per 48 ore.',
    cost: 100,
    icon: '🚀',
    category: 'Boost',
    badgeReward: null
  },
  {
    itemId: 'ADS_STARTER_VOUCHER',
    name: 'Voucher Campagna ADS (+250 Click)',
    description: 'Credito sponsorizzato immediato per promuovere il tuo tool o repo nel network DKP.',
    cost: 180,
    icon: '📢',
    category: 'Ads',
    badgeReward: 'Network Sponsor'
  },
  {
    itemId: 'AI_SCAN_PASS',
    name: 'AI Security Pass (50 Audit SAST)',
    description: 'Sblocca 50 scansioni approfondite di sicurezza e qualità codice nel Vault.',
    cost: 150,
    icon: '🤖',
    category: 'Dev Tools',
    badgeReward: 'Security Auditor'
  },
  {
    itemId: 'VAULT_PRIORITY_SEAL',
    name: 'Sigillo Vault SHA-256 Priority',
    description: 'Notarizzazione prioritaria illimitata con badge crittografico "Vault Master".',
    cost: 200,
    icon: '🔐',
    category: 'Vault',
    badgeReward: 'Vault Master'
  },
  {
    itemId: 'XP_SURGE_PACK',
    name: 'Boost +500 XP Instant Rank',
    description: 'Accelera la scalata di livello e sblocca subito il prossimo Rank Tier.',
    cost: 90,
    icon: '⚡',
    category: 'XP Boost',
    badgeReward: null
  },
  {
    itemId: 'SDK_LICENSE',
    name: 'Licenza DKP SDK Enterprise',
    description: 'Accesso prioritario senza rate-limit alle API REST & Webhook DKP.',
    cost: 300,
    icon: '🔑',
    category: 'Dev Tools',
    badgeReward: 'SDK Enterprise'
  },
  {
    itemId: 'KERNEL_COUNCIL_PASS',
    name: 'Kernel Governance Council Pass',
    description: 'Diritto di voto sulle roadmap tecniche e badge "Founding Council".',
    cost: 400,
    icon: '🏛️',
    category: 'Governance',
    badgeReward: 'Founding Council'
  }
]

const selectedStoreCategory = ref<string>('ALL')
const storeCategories = ['ALL', 'Badge', 'Ads', 'API Keys', 'Dev Tools', 'Boost', 'Vault', 'XP Boost', 'Governance']

const storeItems = computed(() => {
  const apiCatalog = response.value?.rewards || response.value?.rewardsCatalog || response.value?.catalog
  if (Array.isArray(apiCatalog) && apiCatalog.length > 0) {
    const fallbackById = new Map(defaultStoreItems.map((d) => [d.itemId, d]))
    return apiCatalog.map((c: any) => {
      const itemId = String(c.id || c.itemId)
      const fb = fallbackById.get(itemId)
      const isApiKey = itemId.startsWith('API_KEY_') || itemId === 'SDK_LICENSE'
      return {
        itemId,
        name: String(c.title || c.name || fb?.name || itemId),
        description: String(c.description || fb?.description || (isApiKey ? 'Attiva una licenza API/SDK temporanea riscattando $PULSE.' : 'Premio ufficiale del Rewards Store DevKernelPulse.')),
        cost: Number(c.costPulse ?? c.cost ?? fb?.cost ?? 50),
        icon: String(c.icon || fb?.icon || (isApiKey ? '🔑' : '🎁')),
        category: String(c.category || fb?.category || (isApiKey ? 'API Keys' : 'Badge')),
        badgeReward: c.badgeName ?? c.badgeReward ?? fb?.badgeReward ?? null
      }
    })
  }
  return defaultStoreItems
})

const filteredStoreItems = computed(() => {
  if (selectedStoreCategory.value === 'ALL') return storeItems.value
  return storeItems.value.filter(
    (item) => item.category.toLowerCase() === selectedStoreCategory.value.toLowerCase()
  )
})

const purchasingId = ref<string | null>(null)
const redeemedItemIds = ref<string[]>([])

async function purchaseItem(item: any) {
  if (userPulseBalance.value < item.cost) {
    return triggerToast(
      `❌ Saldo insufficiente! Ti mancano ${item.cost - userPulseBalance.value} $PULSE.`,
      'error'
    )
  }

  purchasingId.value = item.itemId

  try {
    // Endpoint principale: server/api/bounties/redeem.post.ts
    const res: any = await $fetch('/api/bounties/redeem', {
      method: 'POST',
      body: {
        bountyId: item.itemId,
        itemId: item.itemId
      }
    })

    if (res?.success) {
      userPulseBalance.value = Number(res.pulseBalance ?? Math.max(0, userPulseBalance.value - item.cost))
      if (res.xpBalance !== undefined) {
        userXpBalance.value = Number(res.xpBalance)
      }
      redeemedItemIds.value.push(item.itemId)

      const awardedBadge = res.badgeAwarded || item.badgeReward
      if (awardedBadge && !userBadges.value.includes(awardedBadge)) {
        userBadges.value.push(awardedBadge)
      }

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('dkp:xp_updated'))
      }

      triggerToast(
        res.message ||
          `🎉 "${item.name}" riscattato!${awardedBadge ? ` Badge sbloccato: [${awardedBadge}]` : ''}`
      )
    }
  } catch (err: any) {
    const status = err?.statusCode || err?.response?.status
    const msg = err?.data?.statusMessage || err?.message || ''

    if (status === 401) {
      triggerToast('🔒 Effettua il login per riscattare premi nel Rewards Store.', 'error')
    } else if (status === 402) {
      triggerToast(`❌ ${msg}`, 'error')
    } else if (status === 404) {
      triggerToast(`⚠️ ${msg || 'Premio non trovato nel catalogo server $PULSE.'}`, 'error')
    } else {
      triggerToast(`❌ ${msg || 'Errore durante il riscatto del premio.'}`, 'error')
    }
  } finally {
    purchasingId.value = null
  }
}

onMounted(() => {
  fetchLiveWallet()
  if (typeof window !== 'undefined') {
    window.addEventListener('dkp:xp_updated', fetchLiveWallet)
  }
})

onUnmounted(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('dkp:xp_updated', fetchLiveWallet)
  }
})
</script>

<template>
  <div class="min-h-screen bg-[#020420] text-slate-100 font-sans px-4 sm:px-6 py-8 sm:py-12 relative">
    <!-- TOAST NOTIFICATION -->
    <Transition name="fade">
      <div
        v-if="showToast"
        class="fixed top-20 sm:top-5 right-1/2 translate-x-1/2 sm:translate-x-0 sm:right-5 bg-slate-950 px-6 py-3 rounded-xl font-bold text-sm z-50 max-w-[92vw] sm:max-w-md text-center border"
        :class="
          toastTone === 'error'
            ? 'border-rose-500 text-rose-300 shadow-[0_4px_20px_rgba(244,63,94,0.25)]'
            : 'border-emerald-500 text-emerald-400 shadow-[0_4px_20px_rgba(16,185,129,0.25)]'
        "
      >
        {{ toastMessage }}
      </div>
    </Transition>

    <div class="max-w-7xl mx-auto flex flex-col gap-6">
      <!-- BARRA NAVIGAZIONE UNIFICATA A 7 TAB (IDENTICA A DASHBOARD & ADS) -->
      <nav class="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 bg-[#090d16] p-2 border border-slate-800 rounded-2xl shadow-xl font-mono">
        <NuxtLink to="/user/dashboard?tab=profile" class="py-2.5 px-3 rounded-xl font-extrabold text-xs text-slate-400 hover:text-white text-center truncate no-underline">
          ⚙️ Profilo
        </NuxtLink>
        <NuxtLink to="/user/dashboard?tab=content" class="py-2.5 px-3 rounded-xl font-extrabold text-xs text-slate-400 hover:text-white text-center truncate no-underline">
          📰 Contenuti &amp; Commenti
        </NuxtLink>
        <NuxtLink to="/user/dashboard?tab=vault" class="py-2.5 px-3 rounded-xl font-extrabold text-xs text-slate-400 hover:text-white text-center truncate no-underline">
          🛡️ Vault
        </NuxtLink>
        <NuxtLink to="/user/dashboard?tab=api" class="py-2.5 px-3 rounded-xl font-extrabold text-xs text-slate-400 hover:text-white text-center truncate no-underline">
          🔑 API Console
        </NuxtLink>
        <NuxtLink to="/user/dashboard?tab=gamification" class="py-2.5 px-3 rounded-xl font-extrabold text-xs text-slate-400 hover:text-white text-center truncate no-underline">
          🏆 XP &amp; Livelli
        </NuxtLink>
        <NuxtLink to="/user/ads" class="py-2.5 px-3 rounded-xl font-extrabold text-xs text-slate-400 hover:text-white text-center truncate no-underline">
          📢 {{ isAdmin ? 'Ads & Affiliate' : 'Le Mie Campagne' }}
        </NuxtLink>
        <span class="py-2.5 px-3 rounded-xl font-extrabold text-xs bg-amber-500/15 border border-amber-500/40 text-amber-400 text-center truncate shadow-sm">
          🎯 Bounties &amp; $PULSE
        </span>
      </nav>

      <!-- HERO WALLET CARD -->
      <div class="bg-[#090d16] border border-emerald-500/30 rounded-3xl p-6 sm:p-10 shadow-2xl flex flex-col lg:flex-row items-center justify-between gap-6 relative overflow-hidden">
        <div class="absolute -right-20 -top-20 w-80 h-80 bg-emerald-500/10 rounded-full blur-[100px] pointer-events-none"></div>
        <div class="absolute -left-20 -bottom-20 w-80 h-80 bg-amber-500/10 rounded-full blur-[100px] pointer-events-none"></div>

        <div class="relative z-10 text-center lg:text-left space-y-2.5">
          <div class="flex flex-wrap items-center justify-center lg:justify-start gap-2.5">
            <h1 class="text-2xl sm:text-4xl font-black text-white tracking-tight m-0">
              $PULSE Economy Hub
            </h1>
            <span class="text-xs bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 px-2.5 py-0.5 rounded-md font-mono font-bold uppercase tracking-wider">
              Live Network
            </span>
            <span class="text-xs bg-cyan-500/15 text-cyan-300 border border-cyan-400/40 px-2.5 py-0.5 rounded-md font-mono font-bold">
              ⚡ {{ userXpBalance.toLocaleString('it-IT') }} XP
            </span>
          </div>

          <p class="text-slate-400 text-xs sm:text-sm m-0 max-w-2xl leading-relaxed">
            Guadagna token <strong class="text-emerald-400">$PULSE</strong> e <strong class="text-cyan-300">XP</strong> risolvendo issue open-source dell'ecosistema DKP e spendili nel Rewards Store per sbloccare badge verificati, boost e crediti ADS.
          </p>

          <div class="flex flex-wrap items-center justify-center lg:justify-start gap-2.5 pt-1 font-mono">
            <NuxtLink
              to="/shop?category=ads"
              class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-400 via-emerald-400 to-cyan-400 text-slate-950 font-extrabold text-xs no-underline hover:opacity-95 transition"
            >
              <span>💳</span>
              <span>Acquista Campagna ADS</span>
            </NuxtLink>
            <NuxtLink
              to="/user/dashboard?tab=gamification"
              class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-cyan-300 font-bold text-xs no-underline transition"
            >
              <span>🏅 I Miei Badge ({{ userBadges.length }})</span>
            </NuxtLink>
            <NuxtLink
              to="/docs/gamification"
              class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-bold text-xs no-underline transition"
            >
              <span>📖 Come funziona (Docs)</span>
            </NuxtLink>
            <NuxtLink
              to="/shop"
              class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/40 text-cyan-300 font-extrabold text-xs no-underline transition"
            >
              <span>⚡ Fast-Track Shop</span>
            </NuxtLink>
          </div>
        </div>

        <!-- SALDO GRANDE CON ANIMAZIONE -->
        <div class="flex items-center gap-4 bg-[#020420] px-6 py-4 rounded-2xl border border-slate-800 shadow-inner shrink-0 relative z-10">
          <div class="flex items-center justify-center w-14 h-14 bg-gradient-to-br from-emerald-400 to-emerald-600 rounded-2xl shadow-[0_0_20px_rgba(16,185,129,0.4)] animate-pulse">
            <span class="text-2xl font-black text-slate-950">P</span>
          </div>
          <div class="text-left">
            <div class="text-[10px] text-slate-500 font-black uppercase tracking-widest">
              {{ isWalletLoading ? 'Sync Neon DB...' : 'Saldo Disponibile' }}
            </div>
            <div class="text-3xl sm:text-4xl font-black text-emerald-400 tracking-tight drop-shadow-[0_0_15px_rgba(16,185,129,0.3)]">
              {{ userPulseBalance.toLocaleString('it-IT') }} <span class="text-xs text-slate-400 font-bold">$PULSE</span>
            </div>
          </div>
        </div>
      </div>

      <!-- MAIN GRID: BOUNTY BOARD & REWARDS STORE -->
      <div class="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
        <!-- COLONNA SINISTRA: BOUNTY BOARD (EARNING) -->
        <div class="xl:col-span-7 flex flex-col gap-5">
          <div class="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <div class="flex items-center gap-2">
              <span class="text-2xl">🎯</span>
              <h2 class="text-xl font-black text-white m-0">Guadagna Token &amp; XP (Bounties)</h2>
            </div>

            <div class="flex items-center gap-3 text-xs text-slate-400 font-mono">
              <span>Taglie Attive: <strong class="text-emerald-400">{{ filteredBounties.length }}</strong></span>
              <button
                type="button"
                @click="() => { refreshBounties(); fetchLiveWallet() }"
                class="px-2.5 py-1 rounded-lg bg-[#090d16] border border-slate-800 hover:border-emerald-500/40 text-emerald-400 font-bold cursor-pointer"
              >
                🔄 Sync
              </button>
            </div>
          </div>

          <!-- BARRA RICERCA E FILTRI -->
          <div class="flex flex-col sm:flex-row gap-3 bg-[#090d16] p-3 border border-slate-800 rounded-2xl">
            <input
              v-model="bountySearchQuery"
              type="text"
              placeholder="🔍 Cerca per repository, titolo o tag (es. SSE, Vault, WASM)..."
              class="flex-1 bg-[#020420] border border-slate-700/80 text-white p-2.5 rounded-xl text-xs outline-none focus:border-emerald-400"
            />
            <div class="flex flex-wrap gap-1">
              <button
                v-for="diff in (['All', 'Easy', 'Medium', 'Hard', 'Expert'] as const)"
                :key="diff"
                type="button"
                @click="selectedDifficulty = diff"
                class="px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer border"
                :class="
                  selectedDifficulty === diff
                    ? 'bg-amber-500/20 text-amber-400 border-amber-500/40'
                    : 'text-slate-400 hover:text-white border-transparent bg-transparent'
                "
              >
                {{ diff }}
              </button>
            </div>
          </div>

          <!-- STATI DI CARICAMENTO / ERRORE -->
          <div v-if="pending" class="text-emerald-400 font-mono flex items-center justify-center p-12 bg-[#090d16] rounded-3xl border border-slate-800 text-xs">
            <span class="animate-spin mr-2">⚡</span> Sincronizzazione rete Bounties...
          </div>

          <div v-else-if="bountyApiFailed" class="p-6 bg-red-950/40 text-red-300 rounded-3xl border border-red-800 text-center text-sm font-bold">
            ✕ Errore durante il caricamento delle bounties dal server. Riprova con Sync.
          </div>

          <div v-else-if="bounties.length === 0" class="p-12 text-center text-slate-400 bg-[#090d16] rounded-3xl border border-slate-800 text-sm">
            Nessuna issue live disponibile da GitHub in questo momento. Riprova più tardi con Sync.
          </div>

          <div v-else-if="filteredBounties.length === 0" class="p-12 text-center text-slate-500 bg-[#090d16] rounded-3xl border border-slate-800 italic text-sm">
            Nessuna taglia trovata con i filtri selezionati.
          </div>

          <!-- LISTA CARDS BOUNTY -->
          <div v-else class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div
              v-for="bounty in filteredBounties"
              :key="bounty.github_issue_id"
              class="bg-[#090d16] border border-slate-800 hover:border-amber-500/50 rounded-2xl p-5 flex flex-col justify-between transition-all hover:-translate-y-1 shadow-xl hover:shadow-[0_8px_25px_rgba(245,158,11,0.15)] group"
            >
              <div class="flex flex-col gap-3">
                <div class="flex justify-between items-start gap-2">
                  <span class="text-[11px] font-mono text-slate-400 truncate">📦 {{ bounty.repo_name }}</span>
                  <div class="flex flex-col items-end gap-1 shrink-0 font-mono">
                    <span class="px-2.5 py-0.5 bg-amber-500/10 text-amber-400 border border-amber-500/30 rounded-lg text-xs font-black">
                      +{{ bounty.reward_pulse }} $PULSE
                    </span>
                    <span v-if="bounty.reward_xp" class="text-[10px] text-cyan-300 font-bold">
                      +{{ bounty.reward_xp }} XP
                    </span>
                  </div>
                </div>

                <a
                  v-if="isGithubUrl(bounty.url)"
                  :href="bounty.url"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="text-white font-extrabold text-sm leading-snug group-hover:text-amber-400 transition-colors no-underline"
                >
                  {{ bounty.title }}
                </a>
                <span
                  v-else
                  class="text-white font-extrabold text-sm leading-snug"
                >
                  {{ bounty.title }}
                </span>

                <!-- TAGS & DIFFICOLTÀ -->
                <div class="flex flex-wrap gap-1.5 mt-1">
                  <span
                    class="text-[10px] font-black px-2 py-0.5 rounded border uppercase"
                    :class="
                      bounty.difficulty === 'Easy'
                        ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                        : bounty.difficulty === 'Medium'
                          ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                          : bounty.difficulty === 'Hard'
                            ? 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                            : 'bg-violet-500/15 text-violet-300 border-violet-500/40'
                    "
                  >
                    {{ bounty.difficulty }}
                  </span>
                  <span
                    v-for="tag in bounty.tags"
                    :key="tag"
                    class="bg-[#020420] text-sky-400 border border-slate-800 text-[10px] px-2 py-0.5 rounded font-mono"
                  >
                    #{{ tag }}
                  </span>
                </div>
              </div>

              <div class="flex justify-between items-center mt-5 pt-4 border-t border-slate-800/80">
                <a
                  :href="bounty.url"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="text-[10px] uppercase font-black text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20 px-2.5 py-1 rounded-md border border-emerald-500/20 no-underline"
                >
                  {{ bounty.source === 'dkp' || !isGithubUrl(bounty.url) ? 'Sfida DKP ↗' : 'Issue GitHub ↗' }}

                </a>

                <button
                  type="button"
                  @click="claimBounty(bounty)"
                  :disabled="claimingId === bounty.github_issue_id || claimedIds.includes(bounty.github_issue_id)"
                  class="px-4 py-2 text-xs font-black rounded-xl transition-all cursor-pointer border-none"
                  :class="
                    claimedIds.includes(bounty.github_issue_id)
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 cursor-default'
                      : 'bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-[0_0_15px_rgba(245,158,11,0.2)] disabled:opacity-50'
                  "
                >
                  {{
                    claimedIds.includes(bounty.github_issue_id)
                      ? '✓ Accettata'
                      : claimingId === bounty.github_issue_id
                        ? 'In corso...'
                        : 'Accetta 🎯'
                  }}
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- COLONNA DESTRA: REWARDS STORE (SPENDING) -->
        <div class="xl:col-span-5 bg-[#090d16] border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl flex flex-col gap-5 h-fit">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <span class="text-2xl">🎁</span>
              <h2 class="text-xl font-black text-white m-0">Rewards Store ($PULSE)</h2>
            </div>
            <span class="text-[11px] font-mono text-slate-400">
              {{ filteredStoreItems.length }} Premi
            </span>
          </div>

          <!-- FILTRO CATEGORIE STORE -->
          <div class="flex flex-wrap gap-1.5 font-mono">
            <button
              v-for="cat in storeCategories"
              :key="cat"
              type="button"
              @click="selectedStoreCategory = cat"
              class="px-2.5 py-1 rounded-lg text-[10px] font-extrabold cursor-pointer border transition-colors"
              :class="
                selectedStoreCategory === cat
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                  : 'bg-[#020420] text-slate-400 hover:text-white border-slate-800'
              "
            >
              {{ cat }}
            </button>
          </div>

          <div class="flex flex-col gap-3.5 max-h-[820px] overflow-y-auto pr-1">
            <div
              v-for="item in filteredStoreItems"
              :key="item.itemId"
              class="bg-[#020420] border border-slate-800/80 hover:border-emerald-500/40 rounded-2xl p-4 flex items-center gap-3.5 transition-colors"
            >
              <div class="text-2xl bg-[#090d16] w-12 h-12 flex items-center justify-center rounded-xl border border-slate-800 shrink-0">
                {{ item.icon }}
              </div>

              <div class="flex-1 min-w-0">
                <div class="flex items-center gap-2 flex-wrap">
                  <h3 class="text-white font-extrabold text-sm m-0 truncate">{{ item.name }}</h3>
                  <span class="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded bg-slate-900 text-cyan-300 border border-slate-700">
                    {{ item.category }}
                  </span>
                  <span
                    v-if="String(item.itemId || '').startsWith('API_KEY_')"
                    class="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-400/40 font-black"
                  >
                    🔥 FREE-TO-BUILD
                  </span>
                </div>
                <p class="text-slate-400 text-xs mt-1 mb-0 leading-relaxed">{{ item.description }}</p>
                <div class="mt-2 flex items-center gap-2 font-mono text-xs">
                  <span class="text-emerald-400 font-black">{{ item.cost }} $PULSE</span>
                  <span v-if="item.badgeReward" class="text-[10px] text-amber-300">
                    &bull; +Badge "{{ item.badgeReward }}"
                  </span>
                </div>
              </div>

              <button
                type="button"
                @click="purchaseItem(item)"
                :disabled="purchasingId === item.itemId || userPulseBalance < item.cost"
                class="shrink-0 px-3.5 py-2.5 text-xs font-black rounded-xl transition-all cursor-pointer border-none"
                :class="
                  redeemedItemIds.includes(item.itemId)
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/40'
                    : userPulseBalance < item.cost
                      ? 'bg-slate-800 text-slate-600 cursor-not-allowed'
                      : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-[0_0_15px_rgba(16,185,129,0.2)]'
                "
              >
                {{
                  purchasingId === item.itemId
                    ? '...'
                    : redeemedItemIds.includes(item.itemId)
                      ? '✓ Riscattato'
                      : userPulseBalance < item.cost
                        ? 'Saldo KO'
                        : 'Sblocca'
                }}
              </button>
            </div>
          </div>

          <div class="border-t border-slate-800 pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p class="text-[11px] text-slate-400 m-0">
              Non vuoi aspettare il prossimo bounty? Acquista <strong class="text-emerald-400">$PULSE</strong>, XP o piani API direttamente nello Shop.
            </p>
            <NuxtLink
              to="/shop"
              class="shrink-0 px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-emerald-400 text-slate-950 font-black text-xs font-mono no-underline text-center hover:brightness-110"
            >
              Vai allo Shop →
            </NuxtLink>
          </div>
        </div>
      </div>
<!-- CIRCUITO DKP ADS + ACQUISTA SPAZIO (ORIZZONTALE) -->
<DkpAdsWidget
  placement="feedInline"
  layout="horizontal"
  :limit="3"
  :show-advertise-link="true"
/>
    </div>
  </div>
</template>

<style scoped>
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.4s ease, transform 0.4s ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
  transform: translateY(-10px);
}
</style>