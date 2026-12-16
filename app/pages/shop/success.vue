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

onMounted(() => {
  sessionId.value = String(route.query.session_id || route.query.token || '')
  provider.value = String(route.query.provider || 'stripe')
})
</script>

<template>
  <div class="min-h-screen bg-[#020420] text-slate-300 py-14 px-4 sm:px-6 font-sans flex items-center justify-center">
    <div class="max-w-xl w-full bg-[#090d16] border border-emerald-500/40 rounded-2xl p-6 sm:p-10 shadow-2xl text-center space-y-6">
      <span class="px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 font-mono text-xs font-extrabold uppercase">
        ✅ PAGAMENTO RICEVUTO • {{ provider.toUpperCase() }}
      </span>

      <h1 class="text-2xl sm:text-3xl font-black text-white m-0">
        Pagamento ricevuto e ordine attivato!
      </h1>

      <p class="text-xs sm:text-sm text-slate-300 leading-relaxed m-0">
        La tua attivazione è stata registrata: trovi la tua chiave API <code class="text-emerald-400 font-mono">dkp_live_...</code>, i tuoi crediti XP o lo stato della campagna Ads direttamente nella tua <strong class="text-white">Dashboard</strong>. Abbiamo inviato la conferma d'ordine e ricevuta digitale al tuo indirizzo email.
      </p>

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

      <p class="text-[11px] text-slate-400 m-0 pt-2 border-t border-slate-800/80">
        Venditore: Alessandro De Paola &bull; Torino (TO), Italia &bull; C.F. DPLLSN76A03E020X &bull; Assistenza: <a href="mailto:support@devkernelpulse.org" class="text-emerald-400 underline">support@devkernelpulse.org</a>
      </p>
    </div>
  </div>
</template>