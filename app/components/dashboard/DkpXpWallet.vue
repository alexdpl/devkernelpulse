<!-- app/components/dashboard/DkpXpWallet.vue -->
<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'
import DkpUserBadges from '~/components/DkpUserBadges.vue'

const wallet = ref({
  xpBalance: 0,
  earnedXp: 0,
  purchasedXp: 0,
  pulseBalance: 0
})
const streak = ref({
  current_streak: 0,
  longest_streak: 0,
  last_active_date: null as string | null
})
const userBadges = ref<any[]>([])
const bounties = ref<any[]>([])
const transactions = ref<any[]>([])
const packs = ref<any[]>([])
const isLoading = ref(true)
const isProcessing = ref(false)
const feedbackMsg = ref('')
const feedbackOk = ref(true)

const auth = typeof useAuthCore === 'function' ? useAuthCore() : null

function syncGlobalAuthBalance(xpVal: number, pulseVal: number) {
  if (auth && auth.user && typeof auth.user === 'object' && 'value' in auth.user && auth.user.value) {
    auth.user.value = {
      ...auth.user.value,
      xp: xpVal,
      pulse_balance: pulseVal
    }
  }
}

async function loadWallet() {
  isLoading.value = true
  try {
    const res: any = await $fetch(`/api/user/wallet?_t=${Date.now()}`, {
      headers: { 'Cache-Control': 'no-cache' }
    })
    if (res?.success) {
      wallet.value = res.wallet
      streak.value = res.streak || streak.value
      userBadges.value = res.badges || []
      bounties.value = res.bounties || []
      transactions.value = res.transactions || []
      packs.value = res.packs || []
      syncGlobalAuthBalance(wallet.value.xpBalance, wallet.value.pulseBalance)
    }
  } catch (err) {
    console.warn('Errore caricamento Wallet:', err)
  } finally {
    isLoading.value = false
  }
}

async function quickBuyPack(packId: string) {
  feedbackMsg.value = ''
  isProcessing.value = true
  try {
    const res: any = await $fetch('/api/shop/buy-xp', {
      method: 'POST',
      body: { packId, paymentMethod: 'Wallet Direct' }
    })
    if (res?.success) {
      feedbackOk.value = true
      feedbackMsg.value = `✅ ${res.message}`
      if (res.wallet) {
        wallet.value = res.wallet
        syncGlobalAuthBalance(wallet.value.xpBalance, wallet.value.pulseBalance)
      }
      if (import.meta.client) window.dispatchEvent(new Event('dkp:xp_updated'))
      await loadWallet()
    }
  } catch (err: any) {
    feedbackOk.value = false
    feedbackMsg.value = `⚠️ ${err?.data?.statusMessage || 'Errore durante l’acquisto.'}`
  } finally {
    isProcessing.value = false
  }
}

async function redeemBounty(bountyId: number) {
  feedbackMsg.value = ''
  isProcessing.value = true
  try {
    const res: any = await $fetch('/api/bounties/redeem', {
      method: 'POST',
      body: { bountyId }
    })
    if (res?.success) {
      feedbackOk.value = true
      feedbackMsg.value = `🎉 ${res.message}`
      if (res.wallet) {
        wallet.value = res.wallet
        syncGlobalAuthBalance(wallet.value.xpBalance, wallet.value.pulseBalance)
      }
      if (import.meta.client) window.dispatchEvent(new Event('dkp:xp_updated'))
      await loadWallet()
    }
  } catch (err: any) {
    feedbackOk.value = false
    feedbackMsg.value = `⚠️ ${err?.data?.statusMessage || 'Errore riscatto premio Bounty.'}`
  } finally {
    isProcessing.value = false
  }
}

onMounted(() => {
  loadWallet()
  if (import.meta.client) {
    window.addEventListener('dkp:xp_updated', loadWallet)
  }
})

onUnmounted(() => {
  if (import.meta.client) {
    window.removeEventListener('dkp:xp_updated', loadWallet)
  }
})
</script>

<template>
  <div class="space-y-6 font-mono">
    <!-- HEADER WALLET & AZIONI ACQUISTA VISIBILI -->
    <div class="bg-gradient-to-br from-[#071124] via-[#050914] to-[#081523] border border-emerald-500/35 rounded-2xl p-6 space-y-5">
      <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span class="px-2.5 py-1 rounded bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-[10px] font-extrabold">
            WALLET PURE SQL &bull; PERSISTENZA VERIFICATA
          </span>
          <h3 class="text-xl font-extrabold text-white font-sans m-0 mt-2">
            Saldo XP, $PULSE &amp; Bounty Rewards
          </h3>
        </div>

        <div class="flex flex-wrap items-center gap-2.5">
          <NuxtLink
            to="/shop?category=xp_packs"
            class="px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-emerald-400 hover:from-amber-300 hover:to-emerald-300 text-slate-950 font-extrabold text-xs no-underline shadow-lg transition-all"
          >
            ⚡ Acquista XP &amp; $PULSE
          </NuxtLink>
          <NuxtLink
            to="/quests"
            class="px-3.5 py-2.5 rounded-xl bg-violet-500/15 hover:bg-violet-500/25 border border-violet-400/50 text-violet-200 font-bold text-xs no-underline transition-colors"
          >
            🎯 Quests
          </NuxtLink>
          <NuxtLink
            to="/docs/gamification"
            class="px-3.5 py-2.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/50 text-cyan-200 font-bold text-xs no-underline transition-colors"
          >
            📘 Regole
          </NuxtLink>
        </div>
      </div>

      <!-- FEEDBACK TOAST INLINE -->
      <div
        v-if="feedbackMsg"
        class="px-4 py-3 rounded-xl text-xs font-bold border"
        :class="feedbackOk ? 'bg-emerald-500/15 border-emerald-400/60 text-emerald-200' : 'bg-rose-500/15 border-rose-400/60 text-rose-200'"
      >
        {{ feedbackMsg }}
      </div>

      <!-- 4 KPI SALDO PERSISTENTE -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div class="bg-[#030712] border border-amber-500/45 rounded-xl p-4 flex flex-col justify-between gap-2">
          <div>
            <div class="text-[10px] text-amber-300 uppercase font-bold">Saldo $PULSE</div>
            <div class="text-2xl font-black text-amber-300 mt-1">
              {{ wallet.pulseBalance.toLocaleString('it-IT') }} <span class="text-xs">$PULSE</span>
            </div>
          </div>
          <NuxtLink
            to="/shop?category=xp_packs"
            class="inline-block text-center py-1.5 px-3 rounded-lg bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/50 text-amber-200 text-[11px] font-extrabold no-underline"
          >
            + Acquista $PULSE
          </NuxtLink>
        </div>

        <div class="bg-[#030712] border border-emerald-500/45 rounded-xl p-4 flex flex-col justify-between gap-2">
          <div>
            <div class="text-[10px] text-emerald-300 uppercase font-bold">Saldo Totale XP</div>
            <div class="text-2xl font-black text-white mt-1">
              {{ wallet.xpBalance.toLocaleString('it-IT') }} <span class="text-xs text-emerald-400">XP</span>
            </div>
          </div>
          <NuxtLink
            to="/shop?category=xp_packs"
            class="inline-block text-center py-1.5 px-3 rounded-lg bg-emerald-400/20 hover:bg-emerald-400/30 border border-emerald-400/50 text-emerald-200 text-[11px] font-extrabold no-underline"
          >
            + Acquista XP
          </NuxtLink>
        </div>

        <div class="bg-[#030712] border border-cyan-500/35 rounded-xl p-4">
          <div class="text-[10px] text-cyan-300 uppercase font-bold">XP Guadagnati vs Acquistati</div>
          <div class="text-sm font-extrabold text-cyan-200 mt-2">
            Guadagnati: {{ wallet.earnedXp.toLocaleString('it-IT') }} XP
          </div>
          <div class="text-xs font-bold text-amber-300 mt-1">
            Acquistati: {{ wallet.purchasedXp.toLocaleString('it-IT') }} XP
          </div>
        </div>

        <div class="bg-[#030712] border border-violet-500/35 rounded-xl p-4">
          <div class="text-[10px] text-violet-300 uppercase font-bold">Streak &amp; Badge Sbloccati</div>
          <div class="text-xl font-black text-amber-300 mt-1">
            🔥 {{ streak.current_streak }} Giorni
          </div>
          <div class="text-[11px] text-slate-400 mt-1">
            Badge permanenti: <strong class="text-white">{{ userBadges.length }}</strong>
          </div>
        </div>
      </div>

      <!-- RICARICA RAPIDA 1-CLICK -->
      <div v-if="packs.length > 0" class="pt-2 border-t border-slate-800/80 space-y-2.5">
        <div class="text-[11px] text-slate-400 uppercase font-bold">Ricarica Rapida Wallet ($PULSE &amp; XP)</div>
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div
            v-for="p in packs.slice(0, 3)"
            :key="p.id"
            class="bg-[#030712] border border-slate-800 hover:border-emerald-400/50 rounded-xl p-3.5 flex items-center justify-between gap-3"
          >
            <div class="min-w-0">
              <div class="text-xs font-extrabold text-white truncate">{{ p.title }}</div>
              <div class="text-[11px] text-amber-300 font-bold mt-0.5">&euro;{{ Number(p.priceEur).toFixed(2) }}</div>
            </div>
            <button
              type="button"
              :disabled="isProcessing"
              @click="quickBuyPack(p.id)"
              class="px-3 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-extrabold cursor-pointer border-none shrink-0 disabled:opacity-50"
            >
              Acquista
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- BOUNTY STORE: RISCATTABILI CON $PULSE / XP -> ASSEGNANO BADGE PERMANENTE -->
    <div class="bg-[#050914] border border-amber-500/35 rounded-2xl p-6 space-y-4">
      <div class="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h4 class="text-base font-extrabold text-amber-300 m-0">🏆 Bounty Rewards &amp; Badge Permanenti</h4>
          <p class="text-xs text-slate-400 font-sans m-0 mt-1">
            Spendi i tuoi $PULSE o XP per sbloccare Badge permanenti visibili subito sul tuo profilo pubblico.
          </p>
        </div>
        <span class="text-xs text-amber-300 font-bold">
          Disponibili: {{ wallet.pulseBalance }} $PULSE &bull; {{ wallet.xpBalance }} XP
        </span>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div
          v-for="b in bounties"
          :key="b.id"
          class="bg-[#090e1c] border rounded-xl p-4 flex flex-col justify-between gap-3"
          :class="b.redeemed ? 'border-emerald-500/50' : 'border-slate-800'"
        >
          <div class="space-y-1.5">
            <div class="flex items-center justify-between gap-2">
              <span class="text-lg">{{ b.icon_svg }} <strong class="text-sm text-white">{{ b.title }}</strong></span>
              <span class="px-2.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/40 text-amber-300 text-xs font-extrabold">
                {{ b.cost_amount }} {{ b.currency === 'PULSE' ? '$PULSE' : 'XP' }}
              </span>
            </div>
            <p class="text-xs text-slate-300 font-sans m-0 leading-relaxed">{{ b.description }}</p>
          </div>

          <div class="flex items-center justify-between pt-2 border-t border-slate-800/80">
            <span v-if="b.redeemed" class="text-xs font-extrabold text-emerald-400">
              ✅ BADGE SBLOCCATO SUL PROFILO
            </span>
            <span v-else class="text-[11px] text-slate-400">
              Assegnazione permanente DB
            </span>

            <button
              v-if="!b.redeemed"
              type="button"
              :disabled="isProcessing"
              @click="redeemBounty(b.id)"
              class="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold cursor-pointer border-none disabled:opacity-50"
            >
              Acquista Premio
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- BADGE POSSEDUTI -->
    <div class="bg-[#050914] border border-slate-800 rounded-2xl p-6 space-y-3">
      <h4 class="text-sm font-extrabold text-white m-0">🏅 I Tuoi Badge Permanenti ({{ userBadges.length }})</h4>
      <div v-if="userBadges.length === 0" class="text-xs text-slate-500">
        Nessun badge ancora sbloccato. Riscatta un Bounty qui sopra o completa una Quest!
      </div>
      <DkpUserBadges v-else :badges="userBadges.map((b) => b.name)" />
    </div>

    <!-- LEDGER TRANSAZIONI PERSISTENTI -->
    <div class="bg-[#050914] border border-slate-800 rounded-2xl p-6 space-y-3">
      <div class="flex items-center justify-between">
        <h4 class="text-sm font-extrabold text-white m-0">📜 Registro Transazioni Wallet (PostgreSQL)</h4>
        <span class="text-[11px] text-slate-500">Ultime {{ transactions.length }}</span>
      </div>

      <div v-if="isLoading" class="text-xs text-cyan-400 animate-pulse">Sincronizzazione ledger...</div>
      <div v-else-if="transactions.length === 0" class="text-xs text-slate-500">Nessuna transazione registrata.</div>
      <div v-else class="space-y-2 max-h-72 overflow-y-auto">
        <div
          v-for="tx in transactions"
          :key="tx.id"
          class="flex items-center justify-between gap-3 bg-[#090e1c] border border-slate-800/90 rounded-xl px-4 py-2.5 text-xs"
        >
          <div class="min-w-0">
            <div class="flex items-center gap-2 flex-wrap">
              <span
                class="px-2 py-0.5 rounded text-[9px] font-black uppercase border"
                :class="
                  tx.source_type === 'purchased'
                    ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                    : tx.source_type === 'bounty'
                      ? 'bg-violet-500/15 text-violet-300 border-violet-500/40'
                      : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                "
              >
                {{ tx.source_type }}
              </span>
              <span class="text-slate-200 font-bold truncate">{{ tx.action }}</span>
            </div>
          </div>

          <span
            class="font-extrabold shrink-0"
            :class="Number(tx.points) >= 0 ? 'text-emerald-400' : 'text-rose-400'"
          >
            {{ Number(tx.points) >= 0 ? `+${tx.points}` : tx.points }} {{ tx.currency === 'PULSE' ? '$PULSE' : 'XP' }}
          </span>
        </div>
      </div>
    </div>
  </div>
</template>