<!-- app/pages/index.vue -->
<script setup lang="ts">
import { ref } from 'vue'
import DkpHomeTelemetry from '~/components/DkpHomeTelemetry.vue'
import DkpRelatedBlogWidget from '~/components/widgets/DkpRelatedBlogWidget.vue'
import DkpRelatedNodesWidget from '~/components/widgets/DkpRelatedNodesWidget.vue'
import DkpHomeBountiesWidget from '~/components/widgets/DkpHomeBountiesWidget.vue'
import DkpAdsWidget from '~/components/ads/DkpAdsWidget.vue'

useDkpSeo({
  title: 'DevKernelPulse — Scansiona la sicurezza del tuo codice via API',
  description: 'API di sicurezza SAST + AI per developer, team DevOps e agenzie software. Crea la tua chiave API gratuita fino a 1.000 richieste al mese.',
  canonicalPath: "/"
})

const copiedHeroCurl = ref(false)

const heroCurlSnippet = `curl -X POST https://devkernelpulse.org/api/tools/sentinel-scan \\
  -H "Authorization: Bearer dkp_live_la_tua_chiave" \\
  -H "Content-Type: application/json" \\
  -d '{"code":"const q = \\"SELECT * FROM users WHERE id=\\" + req.query.id;","language":"typescript"}'`

async function copyHeroCurl() {
  if (!import.meta.client) return
  try {
    await navigator.clipboard.writeText(heroCurlSnippet)
    copiedHeroCurl.value = true
    setTimeout(() => { copiedHeroCurl.value = false }, 2200)
  } catch {}
}

const heroCards = [
    {
    to: '/tools/sentinel-graphrag',
    icon: '🧠',
    badge: 'GRAPHRAG • NEW',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
    title: 'Sentinel GraphRAG',
    desc: 'Audit pre-PR Pure SQL con citazioni SHA-256, Evidence Path, verdetti Sentinelle e gate ABSTAIN.'
  },
  {
    to: '/tools/sentinel-scan',
    icon: '🛡️',
    badge: 'API & SAST',
    badgeClass: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/35',
    title: 'Sentinel Scan API',
    desc: 'Analisi SAST + AI per individuare SQLi, XSS e secret hardcoded con report JSON e hash SHA-256.'
  },
  {
    to: '/tools/openui-studio',
    icon: '🎨',
    badge: 'UI & AGENTS',
    badgeClass: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35',
    title: 'OpenUI Studio & BEMYAGENT',
    desc: 'Generazione interfacce Tailwind in streaming e workspace multi-agente con tracce verificabili.'
  },
  {
    to: '/nodes/n/blockchain-vault',
    icon: '🔐',
    badge: 'SCAN ATTESTATION',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
    title: 'Proof-of-Code Vault',
    desc: 'Notarizzazione crittografica SHA-256 su PostgreSQL per certificare codice e audit tecnici.'
  },
  {
    to: '/nodes',
    icon: '💬',
    badge: 'COMMUNITY & XP',
    badgeClass: 'bg-violet-500/15 text-violet-300 border-violet-500/35',
    title: 'DKP Talks & XP Wallet',
    desc: 'Nodi tecnici, guide pratiche e crediti XP spendibili nello Shop per piani API e campagne.'
  }
]
</script>

<template>
  <div class="bg-dkp-bg text-dkp-text font-display min-h-screen bg-grid-pattern relative">
    <!-- HERO SECTION CONVERSION-FIRST (SOPRA LA PIEGA) -->
    <section class="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 pt-8 sm:pt-12 pb-8">
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
        <!-- Colonna Principale: Promessa, Pubblico e Doppia CTA -->
        <div class="lg:col-span-7 text-left">
          <div class="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/35 font-mono text-xs text-emerald-300 font-bold mb-5">
            <span class="w-2 h-2 rounded-full bg-emerald-400"></span>
            <span>Sentinel Scan &middot; API di sicurezza per developer</span>
          </div>

          <h1 class="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.12] text-white m-0 mb-4">
            Scansiona la sicurezza del tuo codice via API.
            <span class="block text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 via-cyan-400 to-sky-400 mt-1">
              Gratis fino a 1.000 richieste al mese.
            </span>
          </h1>

          <p class="text-slate-300 text-base sm:text-lg leading-relaxed m-0 mb-6 max-w-2xl">
            DevKernelPulse è la piattaforma per <strong class="text-white">developer, team DevOps e agenzie software</strong>: crei una chiave API, integri Sentinel Scan nel tuo flusso di lavoro e ricevi report di sicurezza sul tuo codice. Quando cresci, passi a 50.000 scan al mese a 19 &euro;.
          </p>

          <!-- Doppia CTA Primaria & Secondaria -->
          <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 mb-3">
            <NuxtLink
              to="/login?mode=register&plan=free&redirect=/user/dashboard?tab=api"
              class="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm sm:text-base no-underline transition-all shadow-[0_0_25px_rgba(16,185,129,0.28)]"
            >
              <span>Crea la tua chiave API gratuita</span>
              <span>&rarr;</span>
            </NuxtLink>

            <NuxtLink
              to="/shop"
              class="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-[#090d16] hover:bg-slate-900 border border-slate-700 hover:border-cyan-400 text-white font-bold text-sm sm:text-base no-underline transition-colors"
            >
              <span>Vedi i prezzi</span>
              <span class="text-cyan-400">&rarr;</span>
            </NuxtLink>
          </div>

          <p class="text-xs font-mono text-slate-400 m-0 mb-6">
            Piano gratuito da 1.000 richieste al mese &middot; Nessuna carta di credito richiesta &middot;
            <NuxtLink to="/docs/api" class="text-cyan-300 hover:text-emerald-300 underline">Documentazione completa</NuxtLink>
          </p>

          <!-- 3 Punti Rapidi -->
          <ul class="space-y-2.5 text-xs sm:text-sm text-slate-200 list-none p-0 m-0">
            <li class="flex items-center gap-2.5">
              <span>🔑</span>
              <span>Chiave API <code class="px-1.5 py-0.5 rounded bg-[#090d16] border border-slate-800 text-emerald-300 font-mono text-xs">dkp_live_...</code> generabile subito dopo la registrazione</span>
            </li>
            <li class="flex items-center gap-2.5">
              <span>🛡️</span>
              <span>Report di sicurezza Sentinel Scan (CWE, SQLi, XSS, secret) sul tuo codice</span>
            </li>
            <li class="flex items-center gap-2.5">
              <span>📚</span>
              <span>
                Docs ed esempi pronti:
                <NuxtLink to="/docs/api" class="text-cyan-300 hover:underline font-mono text-xs">devkernelpulse.org/docs/api</NuxtLink>
              </span>
            </li>
          </ul>
        </div>

        <!-- Colonna Destra: Snippet cURL Reale Copiabile -->
        <div class="lg:col-span-5">
          <div class="bg-[#060a14] border border-slate-800 rounded-2xl overflow-hidden shadow-2xl">
            <div class="px-4 py-3 bg-[#0a1020] border-b border-slate-800 flex items-center justify-between gap-2 font-mono text-xs">
              <div class="flex items-center gap-2">
                <span class="w-2.5 h-2.5 rounded-full bg-rose-500/80"></span>
                <span class="w-2.5 h-2.5 rounded-full bg-amber-400/80"></span>
                <span class="w-2.5 h-2.5 rounded-full bg-emerald-400/80"></span>
                <span class="text-slate-400 ml-1">POST /api/tools/sentinel-scan</span>
              </div>
              <button
                type="button"
                @click="copyHeroCurl"
                class="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 text-[11px] font-bold cursor-pointer"
              >
                {{ copiedHeroCurl ? '✓ Copiato' : 'Copia cURL' }}
              </button>
            </div>

            <pre class="p-4 m-0 text-[11px] sm:text-xs font-mono text-emerald-300 overflow-x-auto leading-relaxed"><code>{{ heroCurlSnippet }}</code></pre>

            <div class="px-4 py-3 bg-[#090d16] border-t border-slate-800/80 flex items-center justify-between gap-2 text-[11px] font-mono text-slate-400">
              <span>La tua prima scansione è a una chiamata di distanza.</span>
              <NuxtLink to="/tools/sentinel-scan" class="text-cyan-300 hover:underline shrink-0 font-bold">
                Prova live &rarr;
              </NuxtLink>
            </div>
          </div>
        </div>
      </div>

      <!-- STRISCIA DI FIDUCIA (SOLO FATTI VERIFICABILI) -->
      <div class="mt-8 bg-[#090d16]/95 border border-slate-800 rounded-2xl px-5 py-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-3 text-xs text-slate-300">
        <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span>Creato da <strong class="text-white">Alessandro De Paola</strong>, Lead Engineer Architect</span>
          <span class="text-slate-600">&middot;</span>
          <a href="https://github.com/alexdpl/devkernelpulse" target="_blank" rel="noopener noreferrer" class="text-cyan-300 hover:underline font-semibold">
            Codice su GitHub &nearr;
          </a>
          <span class="text-slate-600">&middot;</span>
          <NuxtLink to="/status" class="text-emerald-300 hover:underline font-semibold">
            Stato del servizio in tempo reale
          </NuxtLink>
          <span class="text-slate-600">&middot;</span>
          <span>Pagamenti sicuri con Stripe e PayPal</span>
        </div>

        <NuxtLink to="/docs/api" class="font-mono text-[11px] text-slate-400 hover:text-white no-underline shrink-0">
          Kernel v2.8 &middot; v2.8.2 (MIT) &amp; MCP &rarr;
        </NuxtLink>
      </div>
    </section>

    <!-- SEZIONE MODULI ECOSISTEMA (SOTTO LA PIEGA) -->
    <section class="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 pt-4 pb-6">
      <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-5">
        <div>
          <span class="text-[11px] font-mono uppercase tracking-wider text-cyan-400 font-bold">Ecosistema Integrato</span>
          <h2 class="text-xl sm:text-2xl font-extrabold text-white m-0 mt-1">
            Tutto quello che puoi attivare con un unico account
          </h2>
        </div>
        <NuxtLink to="/shop" class="text-xs font-mono font-bold text-emerald-400 hover:underline no-underline">
          Confronta piani Free, Pro &amp; Pacchetti &rarr;
        </NuxtLink>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4 text-left">
        <NuxtLink
          v-for="card in heroCards"
          :key="card.to"
          :to="card.to"
          class="bg-dkp-card/95 border border-dkp-border hover:border-cyan-400/60 rounded-2xl p-5 no-underline transition-all card-glow group flex flex-col justify-between gap-4"
        >
          <div class="flex items-center justify-between">
            <span class="text-2xl">{{ card.icon }}</span>
            <span :class="['font-mono text-[10px] font-bold px-2.5 py-0.5 rounded-md border uppercase', card.badgeClass]">
              {{ card.badge }}
            </span>
          </div>
          <div>
            <h3 class="text-base font-bold text-white group-hover:text-dkp-accent transition-colors flex items-center justify-between m-0 mb-1.5">
              <span>{{ card.title }}</span>
              <span class="text-slate-400 group-hover:text-dkp-accent transition-transform group-hover:translate-x-1">&rarr;</span>
            </h3>
            <p class="text-xs text-slate-300 leading-relaxed m-0">{{ card.desc }}</p>
          </div>
        </NuxtLink>
      </div>
    </section>

    <!-- TELEMETRIA LIVE SPOSTATA SOTTO LA PRIMA SCHERMATA -->
    <DkpHomeTelemetry />

    <!-- LAYOUT CON SIDEBAR + CONTENUTI -->
    <DkpLayout :hide-section-header="true" :show-sidebar-ads="true">
      <DkpAdsWidget
        placement="feedInline"
        layout="horizontal"
        :limit="3"
        :show-advertise-link="true"
      />


      <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
        <DkpRelatedBlogWidget />
        <DkpRelatedNodesWidget />
      </div>

      <DkpHomeBountiesWidget />

</DkpLayout>
  </div>
</template>