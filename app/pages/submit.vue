<!-- app/pages/submit.vue -->
<script setup lang="ts">
import { computed, isRef } from 'vue'
import DkpLayout from '~/components/DkpLayout.vue'

useDkpSeo({
  title: 'Create Hub — Pubblica & Guadagna XP | DevKernelPulse',
  description: 'Pubblica articoli tecnici, thread nei Nodi, certificati Proof-of-Code Vault e offerte Tech Jobs oppure riscatta API Keys con $PULSE.',
  canonicalPath: '/submit'
})

const auth = typeof useAuthCore === 'function' ? useAuthCore() : null
const currentUser = computed(() => {
  if (!auth) return null
  return isRef(auth.currentUser) ? auth.currentUser.value : (auth.currentUser || null)
})
const isAuthenticated = computed(() => Boolean(currentUser.value?.username || currentUser.value?.id))

const createCards = [
  {
    badge: 'EDITORIAL HUB',
    reward: '+150 XP',
    title: 'Pubblica un Articolo Tecnico',
    description: 'Guide, benchmark, deep-dive architetturali e post-mortem nell’editor Blog DKP con firma SHA-256.',
    to: '/user/dashboard?tab=content&sub=blog',
    cta: 'Apri Editor Blog →',
    tone: 'border-emerald-500/35 hover:border-emerald-400',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
  },
  {
    badge: 'DKP NODES',
    reward: '+50 XP',
    title: 'Apri un Thread Tecnico',
    description: 'Discussioni verticali, domande di architettura, showcase dei tuoi progetti e debugging con altri dev.',
    to: '/user/dashboard?tab=content&sub=nodes',
    cta: 'Pubblica su DKP Nodes →',
    tone: 'border-cyan-500/35 hover:border-cyan-400',
    badgeClass: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40'
  },
  {
    badge: 'PROOF-OF-CODE',
    reward: '+100 XP',
    title: 'Notarizza Codice nel Vault',
    description: 'Genera un certificato SHA-256 verificabile per snippet, script critici e audit di sicurezza.',
    to: '/user/dashboard?tab=vault',
    cta: 'Vai al Vault SHA-256 →',
    tone: 'border-violet-500/35 hover:border-violet-400',
    badgeClass: 'bg-violet-500/15 text-violet-300 border-violet-500/40'
  },
  {
    badge: 'BOUNTIES & $PULSE',
    reward: 'FINO A +350 $PULSE',
    title: 'Risolvi Taglie & Sblocca API Key',
    description: 'Accumula $PULSE completando sfide DKP e issue GitHub: convertili in API Key PRO ed Enterprise gratis.',
    to: '/bounties',
    cta: 'Entra nell’Arena Bounties →',
    tone: 'border-amber-500/35 hover:border-amber-400',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/40'
  },
  {
    badge: 'TECH JOBS HUB',
    reward: 'HIRING TECH',
    title: 'Esplora o Segnala Opportunità',
    description: 'Posizioni software engineering, DevOps, AI e security curate direttamente dalla community DevKernelPulse.',
    to: '/jobs',
    cta: 'Vai a Tech Jobs →',
    tone: 'border-slate-700 hover:border-sky-400',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/40'
  },
  {
    badge: 'FAST-TRACK SHOP',
    reward: 'SBLOCCO IMMEDIATO',
    title: 'Zero Grind? Vai Diretto a PRO',
    description: 'Attiva subito pacchetti XP, $PULSE o piani API dedicati con attivazione istantanea sulla tua API Console.',
    to: '/shop',
    cta: 'Apri DKP Shop →',
    tone: 'border-emerald-400/40 hover:border-amber-400',
    badgeClass: 'bg-gradient-to-r from-amber-400/20 to-emerald-400/20 text-amber-200 border-amber-400/40'
  }
]
</script>

<template>
  <DkpLayout
    title="DKP Create Hub"
    subtitle="Pubblica contenuti tecnici, notarizza codice e trasforma i tuoi contributi in XP, $PULSE e API Keys."
    seo-title="Create Hub — DevKernelPulse"
    seo-description="Crea articoli Blog, thread su DKP Nodes, certificati Proof-of-Code Vault o accetta Bounties per sbloccare API Keys."
    :show-sidebar-ads="true"
  >
    <div class="space-y-6 font-mono">
      <!-- HERO FREEMIUM -->
      <section class="bg-gradient-to-br from-[#071124] via-[#050914] to-[#04131c] border border-cyan-500/25 rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div class="space-y-2 max-w-2xl">
          <div class="flex flex-wrap items-center gap-2">
            <span class="px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-[11px] font-extrabold">
              PLAY-TO-BUILD · FREEMIUM DKP
            </span>
            <span v-if="isAuthenticated" class="text-xs text-slate-300">
              Builder: <strong class="text-cyan-300">@{{ currentUser?.username }}</strong>
            </span>
          </div>
          <h2 class="text-xl sm:text-2xl font-black text-white font-display m-0">
            Scegli cosa pubblicare oggi
          </h2>
          <p class="text-xs sm:text-sm text-slate-400 font-sans m-0 leading-relaxed">
            Ogni contributo tecnico ti fa salire di livello e accumulare <strong class="text-cyan-300">XP</strong> e <strong class="text-amber-300">$PULSE</strong> da convertire in badge e chiavi API PRO — oppure attiva subito i tuoi crediti nello Shop.
          </p>
        </div>

        <div class="flex flex-wrap gap-2 shrink-0">
          <NuxtLink
            v-if="!isAuthenticated"
            to="/login"
            class="px-4 py-2.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-extrabold text-xs no-underline"
          >
            Accedi &amp; Inizia Gratis
          </NuxtLink>
          <NuxtLink
            to="/docs/gamification"
            class="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-bold text-xs no-underline"
          >
            📖 Regole XP &amp; $PULSE
          </NuxtLink>
        </div>
      </section>

      <!-- GRIGLIA AZIONI -->
      <section class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <NuxtLink
          v-for="card in createCards"
          :key="card.to"
          :to="card.to"
          class="bg-[#050914] border rounded-2xl p-6 flex flex-col justify-between gap-4 no-underline transition-all hover:-translate-y-0.5"
          :class="card.tone"
        >
          <div class="space-y-3">
            <div class="flex items-center justify-between gap-2 flex-wrap">
              <span class="px-2.5 py-0.5 rounded-md border text-[10px] font-black uppercase" :class="card.badgeClass">
                {{ card.badge }}
              </span>
              <span class="text-[11px] font-extrabold text-emerald-400">
                {{ card.reward }}
              </span>
            </div>
            <h3 class="text-lg font-extrabold text-white font-display m-0">
              {{ card.title }}
            </h3>
            <p class="text-xs text-slate-400 font-sans m-0 leading-relaxed">
              {{ card.description }}
            </p>
          </div>
          <span class="text-xs font-extrabold text-cyan-300">
            {{ card.cta }}
          </span>
        </NuxtLink>
      </section>
    </div>
  </DkpLayout>
</template>