<!-- app/pages/shop/success.vue -->
<script setup lang="ts">
import { ref, onMounted } from 'vue'

useDkpSeo({
  title: 'Pagamento Ricevuto — DevKernelPulse v2.8.0',
  description: 'Pagamento confermato su DevKernelPulse. Accedi subito alla tua API Console, al Wallet XP e ai tuoi servizi.',
  type: 'website',
  canonicalPath: '/shop/success'
})

const route = useRoute()
const sessionId = ref('')
const provider = ref('stripe')
const status = ref<'loading' | 'confirmed' | 'error'>('loading')
const errorMessage = ref('')
const issuedLicenseKey = ref('')
const alreadyCompleted = ref(false)

onMounted(async () => {
  const rawProvider = String(route.query.provider || 'stripe').trim().toLowerCase()
  provider.value = rawProvider === 'paypal' ? 'paypal' : 'stripe'
  const token = String(route.query.token || '').trim()
  sessionId.value = String(route.query.session_id || token || '').trim()

  if (provider.value === 'paypal') {
    if (!token) {
      status.value = 'error'
      errorMessage.value = 'Riferimento ordine PayPal mancante nella URL di ritorno.'
      return
    }
    try {
      const res: any = await $fetch('/api/checkout/paypal-capture', {
        method: 'POST',
        body: { paypalOrderId: token }
      })
      if (res?.success && (res.status === 'COMPLETED' || res.status === 'ALREADY_COMPLETED')) {
        status.value = 'confirmed'
        alreadyCompleted.value = res.status === 'ALREADY_COMPLETED'
        issuedLicenseKey.value = String(res.licenseKey || '')
      } else {
        status.value = 'error'
        errorMessage.value = 'PayPal non ha completato la cattura del pagamento (' + String(res?.status || 'UNKNOWN') + ').'
      }
    } catch (err: any) {
      status.value = 'error'
      errorMessage.value = err?.data?.statusMessage || err?.statusMessage || 'Errore durante la conferma finale del pagamento PayPal.'
    }
    return
  }

  status.value = 'confirmed'
})
</script>

<template>
  <div class="min-h-screen bg-[#020420] text-slate-300 py-14 px-4 sm:px-6 font-sans flex items-center justify-center">
    <div
      class="max-w-xl w-full bg-[#090d16] rounded-2xl p-6 sm:p-10 shadow-2xl text-center space-y-6 border"
      :class="status === 'error' ? 'border-rose-500/40' : status === 'loading' ? 'border-cyan-500/40' : 'border-emerald-500/40'"
    >
      <template v-if="status === 'loading'">
        <span class="px-3 py-1 rounded-full bg-cyan-500/15 border border-cyan-500/40 text-cyan-300 font-mono text-xs font-extrabold uppercase">
          CONFERMA IN CORSO • {{ provider.toUpperCase() }}
        </span>
        <h1 class="text-2xl sm:text-3xl font-black text-white m-0">
          Stiamo completando il tuo pagamento...
        </h1>
        <p class="text-xs sm:text-sm text-slate-300 leading-relaxed m-0">
          Attendi qualche secondo senza chiudere questa pagina mentre finalizziamo la cattura su PayPal e attiviamo la tua licenza.
        </p>
      </template>

      <template v-else-if="status === 'error'">
        <span class="px-3 py-1 rounded-full bg-rose-500/15 border border-rose-500/40 text-rose-300 font-mono text-xs font-extrabold uppercase">
          VERIFICA RICHIESTA • {{ provider.toUpperCase() }}
        </span>
        <h1 class="text-2xl sm:text-3xl font-black text-white m-0">
          Conferma pagamento non completata
        </h1>
        <p class="text-xs sm:text-sm text-slate-300 leading-relaxed m-0">
          {{ errorMessage }} Se hai autorizzato il pagamento, contattaci indicando il riferimento qui sotto così verifichiamo e attiviamo manualmente il tuo ordine.
        </p>
        <div v-if="sessionId" class="bg-[#020420] border border-slate-800 rounded-xl p-3.5 font-mono text-xs text-rose-300 break-all">
          Riferimento Ordine: {{ sessionId }}
        </div>
        <div class="flex flex-wrap justify-center gap-3 font-mono text-xs pt-2">
          <NuxtLink to="/shop" class="px-5 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold no-underline">
            Torna allo Shop
          </NuxtLink>
          <a href="mailto:support@devkernelpulse.org" class="px-4 py-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 font-bold no-underline">
            Contatta supporto
          </a>
        </div>
      </template>

      <template v-else>
        <span class="px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 font-mono text-xs font-extrabold uppercase">
          ✅ PAGAMENTO RICEVUTO • {{ provider.toUpperCase() }}
        </span>

        <h1 class="text-2xl sm:text-3xl font-black text-white m-0">
          {{ alreadyCompleted ? 'Ordine già confermato!' : 'Pagamento ricevuto e ordine attivato!' }}
        </h1>

        <p class="text-xs sm:text-sm text-slate-300 leading-relaxed m-0">
          La tua attivazione è stata registrata: trovi la tua chiave API <code class="text-emerald-400 font-mono">dkp_live_...</code>, i tuoi crediti XP o lo stato della campagna Ads direttamente nella tua <strong class="text-white">Dashboard</strong>. Abbiamo inviato la conferma d'ordine e ricevuta digitale al tuo indirizzo email.
        </p>

        <div v-if="issuedLicenseKey" class="bg-[#020420] border border-emerald-500/40 rounded-xl p-3.5 font-mono text-xs text-emerald-300 break-all">
          Chiave Licenza: {{ issuedLicenseKey }}
        </div>

        <div v-if="sessionId" class="bg-[#020420] border border-slate-800 rounded-xl p-3.5 font-mono text-xs text-cyan-300 break-all">
          Riferimento Transazione: {{ sessionId }}
        </div>

        <div class="flex flex-wrap justify-center gap-3 font-mono text-xs pt-2">
          <NuxtLink to="/user/dashboard" class="px-5 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black no-underline">
            Vai alla dashboard &rarr;
          </NuxtLink>
          <NuxtLink to="/user/dashboard?tab=api" class="px-4 py-3 rounded-xl bg-cyan-500/15 border border-cyan-500/40 text-cyan-300 font-bold no-underline">
            🔑 API Console
          </NuxtLink>
          <NuxtLink to="/user/ads" class="px-4 py-3 rounded-xl bg-purple-500/15 border border-purple-500/40 text-purple-300 font-bold no-underline">
            Campagne Ads
          </NuxtLink>
        </div>
      </template>

      <p class="text-[11px] text-slate-400 m-0 pt-2 border-t border-slate-800/80">
        Venditore: Alessandro De Paola &bull; Torino (TO), Italia &bull; C.F. DPLLSN76A03E020X &bull; Assistenza: <a href="mailto:support@devkernelpulse.org" class="text-emerald-400 underline">support@devkernelpulse.org</a>
      </p>
    </div>
  </div>
</template>
