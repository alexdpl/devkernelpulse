<!-- app/components/dashboard/DkpXpWallet.vue -->
<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'

const props = defineProps<{
  userId?: number
}>()

const emit = defineEmits<{
  (e: 'toast', msg: string): void
  (e: 'xpUpdated'): void
}>()

const isLoading = ref(true)
const isBuying = ref(false)
const showBuyModal = ref(false)
const selectedPackId = ref('xp-pack-1500')
const selectedProvider = ref<'stripe' | 'paypal'>('stripe')
const txFilter = ref<'ALL' | 'EARNED' | 'PURCHASED'>('ALL')

const wallet = ref({ xp_balance: 0, earned_xp: 0, purchased_xp: 0 })
const transactions = ref<any[]>([])
const badges = ref<any[]>([])
const streak = ref({ current_streak: 0, longest_streak: 0 })
const packs = ref<any[]>([])

const filteredTransactions = computed(() => {
  if (txFilter.value === 'ALL') return transactions.value
  if (txFilter.value === 'PURCHASED') {
    return transactions.value.filter((t) => String(t.source_type || '').toLowerCase() === 'purchased')
  }
  return transactions.value.filter((t) => String(t.source_type || '').toLowerCase() !== 'purchased')
})

function badgeToneClasses(tone: string) {
  switch (String(tone || '').toLowerCase()) {
    case 'amber':
    case 'gold':
      return 'bg-amber-500/15 border-amber-400/60 text-amber-200'
    case 'violet':
      return 'bg-violet-500/15 border-violet-400/60 text-violet-200'
    case 'cyan':
      return 'bg-cyan-500/15 border-cyan-400/60 text-cyan-200'
    default:
      return 'bg-emerald-500/15 border-emerald-400/60 text-emerald-200'
  }
}

async function fetchWallet() {
  isLoading.value = true
  try {
    const res: any = await $fetch('/api/user/wallet', {
      query: props.userId ? { userId: props.userId } : {}
    })
    if (res?.success) {
      wallet.value = res.wallet || wallet.value
      transactions.value = res.transactions || []
      badges.value = res.badges || []
      streak.value = res.streak || streak.value
      packs.value = res.packs || []
    }
  } finally {
    isLoading.value = false
  }
}

async function buyXpPack() {
  isBuying.value = true
  try {
    const res: any = await $fetch('/api/shop/buy-xp', {
      method: 'POST',
      body: {
        packId: selectedPackId.value,
        paymentProvider: selectedProvider.value
      }
    })
    if (res?.success) {
      emit('toast', `⚡ ${res.message}`)
      emit('xpUpdated')
      if (import.meta.client) window.dispatchEvent(new Event('dkp:xp_updated'))
      showBuyModal.value = false
      await fetchWallet()
    }
  } catch (err: any) {
    emit('toast', `❌ ${err?.data?.statusMessage || 'Errore acquisto pacchetto XP.'}`)
  } finally {
    isBuying.value = false
  }
}

onMounted(fetchWallet)
</script>

<template>
  <div class="flex flex-col gap-6 font-mono">
    <!-- HEADER SALDO WALLET & ACQUISTO RAPIDO -->
    <div class="bg-gradient-to-br from-[#061224] via-[#050914] to-[#130c26] border border-emerald-500/40 rounded-2xl p-6 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
      <div class="space-y-2">
        <div class="flex items-center gap-2 flex-wrap">
          <span class="px-2.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-[10px] font-extrabold">
            DKP WALLET XP &bull; PURE SQL
          </span>
          <span class="px-2.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/40 text-amber-300 text-[10px] font-extrabold">
            🔥 STREAK: {{ streak.current_streak || 0 }} GIORNI (RECORD: {{ streak.longest_streak || 0 }})
          </span>
        </div>

        <div class="text-3xl sm:text-4xl font-black text-white">
          {{ Number(wallet.xp_balance || 0).toLocaleString('it-IT') }}
          <span class="text-emerald-400 text-xl font-extrabold">XP</span>
        </div>

        <p class="text-xs text-slate-400 font-sans m-0">
          Saldo totale verificato su Neon PostgreSQL: unisce gli XP guadagnati nella community e i pacchetti XP acquistati nello Shop.
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-3 shrink-0">
        <button
          type="button"
          @click="showBuyModal = true"
          class="px-5 py-3 rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-400 hover:brightness-110 text-slate-950 font-extrabold text-xs cursor-pointer border-none shadow-lg"
        >
          ⚡ Acquista XP
        </button>

        <NuxtLink
          to="/shop?category=xp_packs"
          class="px-4 py-3 rounded-xl bg-[#020617] border border-amber-500/40 hover:border-amber-400 text-amber-300 font-bold text-xs no-underline"
        >
          🛒 Pacchetti Shop
        </NuxtLink>

        <NuxtLink
          to="/quests"
          class="px-4 py-3 rounded-xl bg-[#020617] border border-violet-500/40 hover:border-violet-400 text-violet-300 font-bold text-xs no-underline"
        >
          🎯 Quests
        </NuxtLink>
      </div>
    </div>

    <!-- BREAKDOWN: SALDO / GUADAGNATI / ACQUISTATI -->
    <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
      <div class="bg-[#030712] border border-emerald-500/35 rounded-xl p-4">
        <div class="text-[10px] text-emerald-400 font-bold uppercase">SALDO XP ATTUALE</div>
        <div class="text-2xl font-black text-white mt-1">{{ Number(wallet.xp_balance || 0).toLocaleString('it-IT') }} XP</div>
      </div>
      <div class="bg-[#030712] border border-cyan-500/35 rounded-xl p-4">
        <div class="text-[10px] text-cyan-400 font-bold uppercase">XP GUADAGNATI</div>
        <div class="text-2xl font-black text-cyan-300 mt-1">{{ Number(wallet.earned_xp || 0).toLocaleString('it-IT') }} XP</div>
      </div>
      <div class="bg-[#030712] border border-amber-500/35 rounded-xl p-4">
        <div class="text-[10px] text-amber-400 font-bold uppercase">XP ACQUISTATI</div>
        <div class="text-2xl font-black text-amber-300 mt-1">{{ Number(wallet.purchased_xp || 0).toLocaleString('it-IT') }} XP</div>
      </div>
    </div>

    <!-- BADGE GUADAGNATI -->
    <div class="bg-[#030712] border border-slate-800 rounded-2xl p-5 space-y-3">
      <div class="flex items-center justify-between">
        <h3 class="text-sm font-extrabold text-white m-0">🛡️ Badge Sbloccati ({{ badges.length }})</h3>
        <NuxtLink to="/docs/gamification" class="text-xs text-cyan-400 hover:text-emerald-300 no-underline">
          Guida XP &amp; Badge &rarr;
        </NuxtLink>
      </div>

      <div v-if="badges.length === 0" class="text-xs text-slate-400">
        Nessun badge ancora sbloccato. Pubblica un thread nei Nodi o completa una Quest su /quests!
      </div>

      <div v-else class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        <div
          v-for="b in badges"
          :key="b.id"
          :class="['rounded-xl p-3.5 border flex items-start gap-3', badgeToneClasses(b.color_tone)]"
        >
          <span class="text-2xl shrink-0">{{ b.icon_svg }}</span>
          <div>
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="font-extrabold text-xs text-white">{{ b.name }}</span>
              <span v-if="b.is_unique" class="px-1.5 py-0.5 rounded bg-amber-400/20 text-amber-300 text-[9px] font-black">UNICO</span>
            </div>
            <p class="text-[11px] text-slate-300 font-sans m-0 mt-1">{{ b.description }}</p>
          </div>
        </div>
      </div>
    </div>

    <!-- STORICO TRANSAZIONI XP -->
    <div class="bg-[#030712] border border-slate-800 rounded-2xl p-5 space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h3 class="text-sm font-extrabold text-white m-0">📜 Registro Transazioni Wallet</h3>
        <div class="flex items-center gap-1.5 text-[11px]">
          <button
            type="button"
            @click="txFilter = 'ALL'"
            :class="['px-3 py-1 rounded-lg border font-bold cursor-pointer', txFilter === 'ALL' ? 'bg-cyan-500 text-slate-950 border-cyan-400' : 'bg-[#090e1c] text-slate-300 border-slate-800']"
          >
            Tutte ({{ transactions.length }})
          </button>
          <button
            type="button"
            @click="txFilter = 'EARNED'"
            :class="['px-3 py-1 rounded-lg border font-bold cursor-pointer', txFilter === 'EARNED' ? 'bg-emerald-500 text-slate-950 border-emerald-400' : 'bg-[#090e1c] text-slate-300 border-slate-800']"
          >
            Guadagnati
          </button>
          <button
            type="button"
            @click="txFilter = 'PURCHASED'"
            :class="['px-3 py-1 rounded-lg border font-bold cursor-pointer', txFilter === 'PURCHASED' ? 'bg-amber-400 text-slate-950 border-amber-300' : 'bg-[#090e1c] text-slate-300 border-slate-800']"
          >
            Acquistati
          </button>
        </div>
      </div>

      <div v-if="isLoading" class="text-center py-6 text-xs text-cyan-400 animate-pulse">Caricamento Wallet...</div>
      <div v-else-if="filteredTransactions.length === 0" class="text-center py-6 text-xs text-slate-400">
        Nessuna transazione registrata in questo filtro.
      </div>
      <div v-else class="divide-y divide-slate-800/80">
        <div v-for="tx in filteredTransactions" :key="tx.id" class="py-3 flex items-center justify-between gap-3">
          <div class="min-w-0">
            <div class="flex items-center gap-2 flex-wrap">
              <span
                class="px-2 py-0.5 rounded text-[9px] font-black uppercase border"
                :class="String(tx.source_type).toLowerCase() === 'purchased' ? 'bg-amber-500/15 text-amber-300 border-amber-500/40' : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'"
              >
                {{ String(tx.source_type).toLowerCase() === 'purchased' ? 'ACQUISTATO' : 'GUADAGNATO' }}
              </span>
              <span class="text-xs font-bold text-slate-100 truncate">{{ tx.action }}</span>
            </div>
            <div class="text-[10px] text-slate-500 mt-0.5">
              {{ tx.created_at ? new Date(tx.created_at).toLocaleString('it-IT') : 'Pure SQL Ledger' }}
            </div>
          </div>
          <span
            class="px-2.5 py-1 rounded-lg text-xs font-extrabold shrink-0"
            :class="Number(tx.points) >= 0 ? 'bg-emerald-500/15 text-emerald-400' : 'bg-rose-500/15 text-rose-400'"
          >
            {{ Number(tx.points) >= 0 ? `+${tx.points}` : tx.points }} XP
          </span>
        </div>
      </div>
    </div>

    <!-- MODALE ACQUISTA XP -->
    <Teleport to="body">
      <div
        v-if="showBuyModal"
        class="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 font-mono"
        @click.self="showBuyModal = false"
      >
        <div class="bg-[#090d16] border border-emerald-500/45 rounded-2xl w-full max-w-lg p-6 shadow-2xl space-y-5">
          <div class="flex items-center justify-between border-b border-slate-800 pb-3">
            <div>
              <span class="text-[10px] text-emerald-400 font-extrabold uppercase">DKP SHOP &bull; XP PACKS</span>
              <h3 class="text-lg font-black text-white m-0">Acquista XP per il tuo Wallet</h3>
            </div>
            <button type="button" @click="showBuyModal = false" class="text-slate-400 hover:text-white cursor-pointer bg-transparent border-none text-sm">✕</button>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              v-for="pack in packs"
              :key="pack.id"
              type="button"
              @click="selectedPackId = pack.id"
              class="text-left p-3.5 rounded-xl border cursor-pointer bg-[#030712] transition-all"
              :class="selectedPackId === pack.id ? 'border-emerald-400 bg-emerald-500/10' : 'border-slate-800 hover:border-slate-600'"
            >
              <div class="flex items-center justify-between">
                <span class="text-[9px] font-black px-2 py-0.5 rounded bg-amber-500/15 text-amber-300">{{ pack.badgeLabel }}</span>
                <span class="text-sm font-black text-white">€{{ Number(pack.priceEur).toFixed(2) }}</span>
              </div>
              <div class="text-xs font-extrabold text-emerald-300 mt-2">
                +{{ (Number(pack.xpAmount) + Number(pack.bonusXp || 0)).toLocaleString('it-IT') }} XP
              </div>
              <div class="text-[11px] text-slate-400 font-sans mt-1">{{ pack.title }}</div>
            </button>
          </div>

          <div class="grid grid-cols-2 gap-2 text-xs">
            <button
              type="button"
              @click="selectedProvider = 'stripe'"
              :class="['py-2.5 px-3 rounded-xl border font-bold cursor-pointer', selectedProvider === 'stripe' ? 'border-emerald-400 bg-emerald-500/15 text-white' : 'border-slate-800 bg-[#030712] text-slate-400']"
            >
              💳 Stripe / Card
            </button>
            <button
              type="button"
              @click="selectedProvider = 'paypal'"
              :class="['py-2.5 px-3 rounded-xl border font-bold cursor-pointer', selectedProvider === 'paypal' ? 'border-cyan-400 bg-cyan-500/15 text-white' : 'border-slate-800 bg-[#030712] text-slate-400']"
            >
              🅿️ PayPal
            </button>
          </div>

          <button
            type="button"
            @click="buyXpPack"
            :disabled="isBuying"
            class="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs cursor-pointer border-none disabled:opacity-50"
          >
            {{ isBuying ? 'Accredito atomico su Wallet...' : 'Conferma Acquisto & Accredita XP' }}
          </button>
        </div>
      </div>
    </Teleport>
  </div>
</template>