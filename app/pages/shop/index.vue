<!-- app/pages/shop/index.vue -->
<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useShop, type ShopProduct, type ShopCategory } from '~/composables/useShop'
import DkpAdsWidget from '~/components/ads/DkpAdsWidget.vue'
import DkpAdStrip from '~/components/DkpAdStrip.vue'

useDkpSeo({
  title: 'DKP Shop: Piano Free, API Sentinel Scan, Pacchetti XP & Ads — DevKernelPulse',
  description: 'Attiva il Piano Free da 1.000 richieste/mese o scegli i piani Sentinel Scan Pro, pacchetti XP e campagne Ads con pagamento sicuro Stripe o PayPal.',
  type: 'website',
  canonicalPath: '/shop'
})

const route = useRoute()
const router = useRouter()
const { products } = useShop()

const xpShopItems: ShopProduct[] = [
  {
    id: 'xp-pack-500',
    category: 'xp_packs' as any,
    title: 'Starter Kernel Pack (500 XP)',
    description: '500 XP accreditati subito nel tuo Wallet per accumulare credito spendibile su piani Pro, Credit Pack Vault e campagne Ads.',
    price: 4.99,
    billingCycle: 'one_time',
    version: 'v2.8.0-PURE-SQL-NEXT',
    quotaLabel: '+500 XP Immediati • Nessuna scadenza',
    features: ['Accredito istantaneo su Wallet XP', 'Sblocca badge e visibilità nei Nodi', 'Pagamento unico senza rinnovo'],
    badge: 'XP STARTER'
  },
  {
    id: 'xp-pack-1500',
    category: 'xp_packs' as any,
    title: 'Builder Surge Pack (1.650 XP)',
    description: '1.500 XP base + 150 XP bonus (+10%): oltre la metà dei 2.500 XP necessari per riscattare 1 mese di Sentinel Scan Pro.',
    price: 12.99,
    billingCycle: 'one_time',
    version: 'v2.8.0-PURE-SQL-NEXT',
    quotaLabel: '+1.650 XP Totali (+150 XP Bonus)',
    features: ['+10% XP Bonus incluso', 'Spendibile nello Shop (2.500 XP = 1 mese Pro)', 'Pagamento unico senza rinnovo'],
    badge: '+10% BONUS XP',
    highlighted: true
  },
  {
    id: 'xp-pack-5000',
    category: 'xp_packs' as any,
    title: 'Architect Core Pack (5.750 XP)',
    description: '5.000 XP + 750 XP bonus (+15%): sufficiente per riscattare 2 mesi di Sentinel Pro oppure 1 Campagna Ads da 15.000 visualizzazioni.',
    price: 34.99,
    billingCycle: 'one_time',
    version: 'v2.8.0-PURE-SQL-NEXT',
    quotaLabel: '+5.750 XP Totali (+750 XP Bonus)',
    features: ['+15% XP Bonus incluso', 'Equivale a 2 mesi Pro o 1 Campagna Ads 15k', 'Pagamento unico senza rinnovo'],
    badge: '+15% BONUS XP'
  }
]

const xpRedemptionCatalog = [
  { xp: '2.500 XP', reward: 'Sentinel Scan SaaS — Pro (1 mese, 50.000 scan)', value: 'Valore 19,00 €' },
  { xp: '3.500 XP', reward: 'Proof of Safety Credit Pack (25.000 crediti)', value: 'Valore 29,00 €' },
  { xp: '4.000 XP', reward: 'Campagna Ads Visualizzazioni (15.000 Imp)', value: 'Valore 39,00 €' },
  { xp: '5.000 XP', reward: 'OpenUI Studio + BEMYAGENT SaaS (1 mese)', value: 'Valore 39,00 €' }
]

const mergedProducts = computed(() => [...products.value, ...xpShopItems])
const searchQuery = ref('')
const activeCategory = ref<'ALL' | 'xp_packs' | ShopCategory>('ALL')

onMounted(() => {
  const qCat = String(route.query.category || '').trim()
  if (qCat === 'xp_packs' || qCat === 'sponsored_ads' || qCat === 'api_pass' || qCat === 'vault_pro') {
    activeCategory.value = qCat as any
  }
})

const counts = computed(() => ({
  ALL: mergedProducts.value.length,
  api_pass: products.value.filter(p => p.category === 'api_pass').length,
  vault_pro: products.value.filter(p => p.category === 'vault_pro').length,
  sponsored_ads: products.value.filter(p => p.category === 'sponsored_ads').length,
  xp_packs: xpShopItems.length
}))

const filteredProducts = computed(() => {
  const q = searchQuery.value.toLowerCase().trim()
  return mergedProducts.value.filter(p => {
    const matchCat = activeCategory.value === 'ALL' || (p.category as string) === activeCategory.value
    if (!matchCat) return false
    if (!q) return true
    return (
      p.title.toLowerCase().includes(q) ||
      p.description.toLowerCase().includes(q) ||
      p.quotaLabel.toLowerCase().includes(q)
    )
  })
})

const showModal = ref(false)
const selectedProduct = ref<ShopProduct | null>(null)
const customerEmail = ref('')
const paymentProvider = ref<'stripe' | 'paypal'>('stripe')
const acceptedTerms = ref(false)
const isLoading = ref(false)
const errorMessage = ref('')
const successMessage = ref('')

const nextRenewalDateLabel = computed(() => {
  const d = new Date()
  d.setDate(d.getDate() + 30)
  return d.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric' })
})

const productCheckoutNote = computed(() => {
  const item = selectedProduct.value
  if (!item) return ''
  if (item.billingCycle === 'monthly') {
    return `Rinnovo automatico il ${nextRenewalDateLabel.value} a ${item.price.toFixed(2)} €/mese finché non disdici. Puoi disdire in qualsiasi momento dalla dashboard o scrivendo a support@devkernelpulse.org: il piano resta attivo fino alla fine del periodo già pagato. A quota esaurita le richieste extra vengono messe in pausa fino al rinnovo senza addebiti automatici.`
  }
  if (String(item.id).startsWith('xp-pack-')) {
    return 'Pagamento unico, nessun rinnovo. Gli XP vengono accreditati subito nel Wallet dopo la conferma del pagamento, non scadono e sono spendibili nello Shop per piani Pro, credit pack e campagne Ads (non convertibili in denaro).'
  }
  if (item.category === 'sponsored_ads') {
    return 'Pagamento unico, nessun rinnovo. La campagna viene attivata entro 12 ore dalla verifica del link e resta attiva fino al completo raggiungimento delle impressioni o dei click acquistati (estensione gratuita fino a completamento).'
  }
  return 'Pagamento unico, nessun rinnovo. I 25.000 crediti Audit & Vault vengono attivati subito dopo la conferma del pagamento e non hanno scadenza mensile.'
})

function handleProductAction(product: ShopProduct) {
  if (Number(product.price) === 0 || product.id === 'sentinel-free-tier') {
    router.push('/login?mode=register&plan=free&redirect=/user/dashboard?tab=api')
    return
  }
  openCheckout(product)
}

function openCheckout(product: ShopProduct) {
  selectedProduct.value = product
  acceptedTerms.value = false
  errorMessage.value = ''
  successMessage.value = ''
  showModal.value = true
}

function closeModal() {
  if (isLoading.value) return
  showModal.value = false
  selectedProduct.value = null
}

async function executeCheckout() {
  if (!selectedProduct.value || !customerEmail.value.trim()) return
  if (!acceptedTerms.value) {
    errorMessage.value = 'Spunta la casella di accettazione dei Termini di servizio e dell’Informativa privacy prima di pagare.'
    return
  }

  isLoading.value = true
  errorMessage.value = ''

  try {
    if (String(selectedProduct.value.id).startsWith('xp-pack-')) {
      const res: any = await $fetch('/api/shop/buy-xp', {
        method: 'POST',
        body: {
          packId: selectedProduct.value.id,
          paymentProvider: paymentProvider.value
        }
      })
      if (res?.success) {
        successMessage.value = `${res.message} Ricevuta inviata a ${customerEmail.value.trim()}.`
        if (import.meta.client) window.dispatchEvent(new Event('dkp:xp_updated'))
        isLoading.value = false
        setTimeout(() => closeModal(), 2000)
        return
      }
    }

    const endpoint = paymentProvider.value === 'stripe' ? '/api/checkout/stripe' : '/api/checkout/paypal'
    const res: any = await $fetch(endpoint, {
      method: 'POST',
      body: {
        productId: selectedProduct.value.id,
        productName: selectedProduct.value.title,
        amount: selectedProduct.value.price,
        billingCycle: selectedProduct.value.billingCycle,
        customerEmail: customerEmail.value.trim()
      }
    })

    const redirectUrl = res?.checkoutUrl || res?.approveUrl
    if (redirectUrl) {
      window.location.href = redirectUrl
    } else {
      throw new Error('URL di pagamento non restituito dal server.')
    }
  } catch (err: any) {
    errorMessage.value =
      err?.data?.statusMessage ||
      err?.message ||
      'Il pagamento non è andato a buon fine e non ti è stato addebitato nulla. Riprova o scrivi a support@devkernelpulse.org.'
    isLoading.value = false
  }
}
</script>

<template>
  <div class="min-h-screen bg-[#020420] text-slate-300 py-10 px-4 sm:px-6 font-sans">
    <div class="max-w-7xl mx-auto flex flex-col gap-8">
      <header class="text-center flex flex-col items-center gap-3.5 py-2">
        <div class="flex flex-wrap items-center justify-center gap-2 font-mono">
          <span class="bg-emerald-500/15 text-emerald-400 border border-emerald-500/40 px-3.5 py-1 rounded-full text-xs font-black uppercase">
            PIANI API FREE &amp; PRO &bull; STRIPE &amp; PAYPAL
          </span>
          <NuxtLink
            to="/user/dashboard?tab=gamification"
            class="bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/40 px-3 py-1 rounded-full text-[11px] font-mono font-bold no-underline"
          >
            ⚡ Il Mio Wallet XP
          </NuxtLink>
          <NuxtLink
            to="/user/ads"
            class="bg-purple-500/15 hover:bg-purple-500/25 text-purple-300 border border-purple-500/40 px-3 py-1 rounded-full text-[11px] font-mono font-bold no-underline"
          >
            I Miei Link &amp; Ads
          </NuxtLink>
        </div>

        <h1 class="text-3xl sm:text-5xl font-black text-white tracking-tight m-0">
          Piani API <span class="text-emerald-400">Free &amp; Pro</span>, <span class="text-amber-300">XP</span> &amp; Ads
        </h1>

        <p class="text-slate-400 text-sm sm:text-base max-w-2xl leading-relaxed m-0">
          Inizia gratis con <strong class="text-white">1.000 richieste/mese</strong> oppure attiva subito piani API, pacchetti XP e campagne Ads. Prezzi finali in Euro (IVA non esposta, C.F. DPLLSN76A03E020X).
        </p>
      </header>

      <!-- BARRA FILTRI -->
      <section class="bg-[#090d16] border border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row justify-between items-stretch lg:items-center gap-4 font-mono text-xs">
        <input
          v-model="searchQuery"
          type="text"
          placeholder="Filtra piano Free, SaaS Pro, pacchetti XP o campagne Ads..."
          class="flex-1 bg-[#020420] border border-slate-800 focus:border-emerald-400 text-white px-4 py-2.5 rounded-xl outline-none"
        />

        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            @click="activeCategory = 'ALL'"
            :class="['px-3.5 py-2 rounded-xl border font-bold cursor-pointer', activeCategory === 'ALL' ? 'bg-emerald-500 text-slate-950 border-emerald-400' : 'bg-[#020420] text-slate-300 border-slate-800']"
          >
            Tutti ({{ counts.ALL }})
          </button>
          <button
            type="button"
            @click="activeCategory = 'api_pass'"
            :class="['px-3.5 py-2 rounded-xl border font-bold cursor-pointer', activeCategory === 'api_pass' ? 'bg-cyan-400 text-slate-950 border-cyan-300' : 'bg-[#020420] text-cyan-300 border-cyan-500/40']"
          >
            🔑 Piani API ({{ counts.api_pass }})
          </button>
          <button
            type="button"
            @click="activeCategory = 'xp_packs'"
            :class="['px-3.5 py-2 rounded-xl border font-bold cursor-pointer', activeCategory === 'xp_packs' ? 'bg-amber-400 text-slate-950 border-amber-300' : 'bg-[#020420] text-amber-300 border-amber-500/40']"
          >
            ⚡ Pacchetti XP ({{ counts.xp_packs }})
          </button>
          <button
            type="button"
            @click="activeCategory = 'sponsored_ads'"
            :class="['px-3.5 py-2 rounded-xl border font-bold cursor-pointer', activeCategory === 'sponsored_ads' ? 'bg-purple-500 text-white border-purple-400' : 'bg-[#020420] text-slate-300 border-slate-800']"
          >
            Campagne Ads ({{ counts.sponsored_ads }})
          </button>
          <button
            type="button"
            @click="activeCategory = 'vault_pro'"
            :class="['px-3.5 py-2 rounded-xl border font-bold cursor-pointer', activeCategory === 'vault_pro' ? 'bg-emerald-400 text-slate-950 border-emerald-300' : 'bg-[#020420] text-slate-300 border-slate-800']"
          >
            Proof of Safety ({{ counts.vault_pro }})
          </button>
        </div>
      </section>

      <!-- GRIGLIA PRODOTTI -->
      <section class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <article
          v-for="item in filteredProducts"
          :key="item.id"
          :class="['bg-[#090d16] border rounded-2xl p-6 flex flex-col justify-between gap-5 shadow-xl', item.highlighted ? 'border-emerald-500/60' : 'border-slate-800']"
        >
          <div class="space-y-3">
            <div class="flex items-center justify-between gap-2 font-mono">
              <span class="px-2.5 py-0.5 rounded text-[10px] font-black uppercase bg-emerald-500/15 text-emerald-300 border border-emerald-500/35">
                {{ item.badge || item.category }}
              </span>
              <div class="text-right">
                <span class="text-2xl font-black text-white">
                  {{ Number(item.price) === 0 ? '0 €' : `${item.price.toFixed(2).replace('.', ',')} €` }}
                </span>
                <span class="block text-[10px] text-slate-400">
                  {{ Number(item.price) === 0 ? 'gratis per sempre' : item.billingCycle === 'monthly' ? '/mese • disdici quando vuoi' : 'una tantum • nessun rinnovo' }}
                </span>
              </div>
            </div>

            <h2 class="text-lg font-extrabold text-white m-0">{{ item.title }}</h2>
            <p class="text-xs text-slate-400 leading-relaxed m-0">{{ item.description }}</p>

            <div class="bg-[#020420] border border-slate-800 rounded-xl p-3 font-mono text-[11px] text-cyan-300">
              {{ item.quotaLabel }}
            </div>

            <ul class="space-y-1.5 text-xs text-slate-300 list-none p-0 m-0">
              <li v-for="feat in item.features" :key="feat" class="flex items-start gap-2">
                <span class="text-emerald-400 font-bold">+</span>
                <span>{{ feat }}</span>
              </li>
            </ul>
          </div>

          <button
            type="button"
            @click="handleProductAction(item)"
            :class="[
              'w-full py-3 px-4 rounded-xl font-mono font-black text-xs cursor-pointer transition-colors',
              Number(item.price) === 0
                ? 'bg-cyan-400 hover:bg-cyan-300 text-slate-950'
                : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
            ]"
          >
            {{
              Number(item.price) === 0
                ? '🔑 Crea chiave gratuita →'
                : String(item.id).startsWith('xp-pack-')
                  ? `⚡ Acquista (${item.price.toFixed(2).replace('.', ',')} €)`
                  : `Attiva ora (${item.price.toFixed(2).replace('.', ',')} €)`
            }}
          </button>
        </article>
      </section>

      <!-- CATALOGO RISCATTO XP (P1.4) -->
      <section class="bg-[#090d16] border border-amber-500/35 rounded-2xl p-6">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <span class="text-[11px] font-mono font-bold uppercase text-amber-300">⚡ Catalogo Riscatto XP</span>
            <h2 class="text-lg sm:text-xl font-extrabold text-white m-0 mt-0.5">
              Cosa puoi riscattare con i tuoi XP
            </h2>
          </div>
          <NuxtLink to="/docs/gamification" class="text-xs font-mono font-bold text-amber-300 hover:underline no-underline">
            Regole Wallet XP &rarr;
          </NuxtLink>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div
            v-for="red in xpRedemptionCatalog"
            :key="red.xp"
            class="bg-[#020420] border border-slate-800 rounded-xl p-4 flex flex-col justify-between gap-2"
          >
            <div class="flex items-center justify-between font-mono">
              <span class="text-sm font-black text-amber-300">{{ red.xp }}</span>
              <span class="text-[10px] text-slate-400">{{ red.value }}</span>
            </div>
            <p class="text-xs text-slate-200 m-0 leading-relaxed">{{ red.reward }}</p>
          </div>
        </div>
      </section>

      <DkpAdsWidget
        placement="feedInline"
        layout="horizontal"
        :limit="3"
        :show-advertise-link="true"
      />

      <DkpAdStrip
        layout="horizontal"
        category-tag="DKP NETWORK &bull; APPROFONDIMENTI DAL VAULT"
      />
    </div>

    <!-- MODALE CHECKOUT COMPLETO (P0.3) -->
    <Teleport to="body">
      <div
        v-if="showModal && selectedProduct"
        class="fixed inset-0 z-50 bg-[#020420]/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
        @click.self="closeModal"
      >
        <div class="bg-[#090d16] border border-slate-800 rounded-2xl w-full max-w-lg p-6 shadow-2xl space-y-4 my-auto">
          <div class="flex items-start justify-between border-b border-slate-800 pb-3 gap-3">
            <div>
              <span class="text-[10px] font-mono font-extrabold text-emerald-400 uppercase">Completa l'acquisto</span>
              <h3 class="text-lg font-black text-white m-0 mt-0.5">{{ selectedProduct.title }}</h3>
              <p class="text-xs text-slate-400 m-0 mt-1">
                Pagamento sicuro con Stripe o PayPal. Riceverai la conferma via email.
              </p>
            </div>
            <button type="button" @click="closeModal" class="text-slate-400 hover:text-white text-sm font-mono cursor-pointer px-2 py-1">X</button>
          </div>

          <!-- RIEPILOGO ORDINE COMPLETO -->
          <div class="bg-[#050914] border border-slate-800 rounded-xl p-4 space-y-2 text-xs">
            <div class="flex items-center justify-between">
              <span class="text-slate-400">Piano / Pacchetto:</span>
              <span class="font-bold text-white">{{ selectedProduct.quotaLabel }}</span>
            </div>
            <div class="flex items-center justify-between">
              <span class="text-slate-400">Fatturazione:</span>
              <span class="font-mono text-cyan-300">
                {{ selectedProduct.billingCycle === 'monthly' ? 'Abbonamento mensile' : 'Pagamento unico, nessun rinnovo' }}
              </span>
            </div>
            <div class="flex items-center justify-between">
              <span class="text-slate-400">Regime fiscale:</span>
              <span class="text-slate-300">IVA non esposta (C.F. DPLLSN76A03E020X)</span>
            </div>
            <div class="pt-2 border-t border-slate-800 flex items-center justify-between text-sm">
              <span class="font-bold text-white">Totale da pagare oggi:</span>
              <span class="text-xl font-mono font-black text-emerald-400">
                {{ selectedProduct.price.toFixed(2).replace('.', ',') }} €
              </span>
            </div>
            <p class="text-[11px] text-slate-400 leading-relaxed m-0 pt-1">
              {{ productCheckoutNote }}
            </p>
          </div>

          <form @submit.prevent="executeCheckout" class="space-y-4 font-mono text-xs">
            <div>
              <label class="block text-slate-300 font-bold mb-1">Email per ricevuta e attivazione *</label>
              <input
                v-model="customerEmail"
                type="email"
                required
                placeholder="dev@dominio.com"
                class="w-full bg-[#020420] border border-slate-800 focus:border-emerald-400 text-white px-3.5 py-2.5 rounded-xl outline-none box-border"
              />
            </div>

            <div class="grid grid-cols-2 gap-2">
              <label :class="['flex items-center gap-2 p-3 rounded-xl border cursor-pointer', paymentProvider === 'stripe' ? 'border-emerald-500 bg-emerald-500/10 text-white' : 'border-slate-800 bg-[#020420] text-slate-400']">
                <input v-model="paymentProvider" type="radio" value="stripe" class="accent-emerald-500" />
                <span>Stripe / Carta</span>
              </label>
              <label :class="['flex items-center gap-2 p-3 rounded-xl border cursor-pointer', paymentProvider === 'paypal' ? 'border-emerald-500 bg-emerald-500/10 text-white' : 'border-slate-800 bg-[#020420] text-slate-400']">
                <input v-model="paymentProvider" type="radio" value="paypal" class="accent-emerald-500" />
                <span>PayPal</span>
              </label>
            </div>

            <!-- CASELLA OBBLIGATORIA ACCETTAZIONE TERMINI & PRIVACY -->
            <label class="flex items-start gap-2.5 text-[11px] font-sans text-slate-300 leading-relaxed cursor-pointer">
              <input v-model="acceptedTerms" type="checkbox" required class="mt-0.5 accent-emerald-500" />
              <span>
                Ho letto e accetto i
                <NuxtLink to="/legal/terms" target="_blank" class="text-cyan-300 underline">Termini di servizio</NuxtLink>
                (inclusi rinnovi e
                <NuxtLink to="/legal/terms#recesso-rimborsi" target="_blank" class="text-cyan-300 underline">politica rimborsi</NuxtLink>)
                e l'<NuxtLink to="/legal/privacy" target="_blank" class="text-cyan-300 underline">Informativa privacy</NuxtLink>,
                e richiedo l'attivazione immediata del servizio.
              </span>
            </label>

            <div v-if="successMessage" class="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 font-sans">
              ✅ {{ successMessage }}
            </div>

            <div v-if="errorMessage" class="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 font-sans">
              ⚠️ {{ errorMessage }}
            </div>

            <button
              type="submit"
              :disabled="isLoading || !acceptedTerms"
              class="w-full py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm cursor-pointer disabled:opacity-50"
            >
              {{ isLoading ? 'Connessione al gateway...' : `Paga ${selectedProduct.price.toFixed(2).replace('.', ',')} € ora` }}
            </button>

            <div class="text-[10px] font-sans text-slate-400 space-y-1 pt-1 border-t border-slate-800/80">
              <p class="m-0">🔒 Pagamento cifrato gestito da Stripe/PayPal — i dati della tua carta non transitano sui nostri server.</p>
              <p class="m-0">Venditore: Alessandro De Paola — Torino (TO), Italia &bull; C.F. DPLLSN76A03E020X &bull; Assistenza: support@devkernelpulse.org</p>
            </div>
          </form>
        </div>
      </div>
    </Teleport>
  </div>
</template>