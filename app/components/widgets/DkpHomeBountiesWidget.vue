<!-- app/components/widgets/DkpHomeBountiesWidget.vue -->
<script setup lang="ts">
import { computed } from 'vue'

const { data: bountiesRes } = await useFetch<any>('/api/bounties', {
  key: 'home-bounties-preview',
  default: () => ({ bounties: [], rewards: [] })
})

const fallbackBounties = [
  {
    id: 'b1',
    title: 'API Key Dev Boost (5.000 req · 14gg)',
    tag: 'API PASS',
    rewardLabel: '120 PULSE',
    xpLabel: '+75 XP',
    difficulty: 'EASY',
    desc: 'Riscatta una chiave API PRO temporanea usando i tuoi token accumulati in community.'
  },
  {
    id: 'b2',
    title: 'API Key PRO Pass (25.000 req · 30gg)',
    tag: 'PRO TIER',
    rewardLabel: '350 PULSE',
    xpLabel: '+200 XP',
    difficulty: 'MEDIUM',
    desc: 'Sblocca 30 giorni completi di scansioni SAST + AI senza carta di credito.'
  },
  {
    id: 'b3',
    title: 'Kernel Governance & Enterprise Pass',
    tag: 'ENTERPRISE',
    rewardLabel: '1.800 PULSE',
    xpLabel: '+1.000 XP',
    difficulty: 'HARD',
    desc: 'Sandbox da 100.000 req/mese e badge permanente Kernel Sovereign nel tuo profilo.'
  }
]

const previewCards = computed(() => {
  const live = Array.isArray(bountiesRes.value?.bounties) ? bountiesRes.value.bounties : []
  if (live.length >= 3) {
    return live.slice(0, 3).map((b: any, idx: number) => ({
      id: String(b.github_issue_id || b.id || idx),
      title: String(b.title || 'Bounty Tecnica'),
      tag: String(b.repo_name || 'OPEN SOURCE').split('/').pop()?.toUpperCase() || 'BOUNTY',
      rewardLabel: String(b.reward_pulse || 100) + ' PULSE',
      xpLabel: '+' + String(b.reward_xp || 150) + ' XP',
      difficulty: String(b.difficulty || 'MEDIUM').toUpperCase(),
      desc: 'Risolvi la issue e richiedi accredito diretto sul Wallet della tua Dashboard.'
    }))
  }
  return fallbackBounties
})
</script>

<template>
  <section
    id="bounties-home"
    class="mt-6 bg-[#080e1e]/95 border border-amber-500/35 rounded-2xl p-5 sm:p-6 shadow-2xl"
  >
    <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-5">
      <div class="space-y-1">
        <div class="inline-flex items-center gap-2 font-mono text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
          <span class="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-400/40">BOUNTY ARENA</span>
          <span class="text-slate-400">Economia XP &amp; Token</span>
        </div>
        <h2 class="text-lg sm:text-xl font-extrabold text-white m-0">
          Guadagna token e sblocca chiavi API PRO gratis
        </h2>
        <p class="text-xs sm:text-sm text-slate-400 m-0 max-w-2xl">
          1. Crea un account o accedi &middot; 2. Accumula $PULSE su quest e bounties &middot; 3. Riscatta pass API dalla tua Dashboard (login richiesto).
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2.5 shrink-0 font-mono text-xs">
        <NuxtLink
          to="/docs/gamification"
          class="px-3.5 py-2 rounded-xl bg-[#030712] hover:bg-slate-900 border border-slate-700 hover:border-cyan-400 text-cyan-300 font-bold no-underline transition-colors"
        >
          Docs XP &amp; Bounties
        </NuxtLink>
        <NuxtLink
          to="/user/dashboard?tab=bounties"
          class="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold no-underline transition-colors"
        >
          Apri in Dashboard &rarr;
        </NuxtLink>
      </div>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
      <NuxtLink
        v-for="item in previewCards"
        :key="item.id"
        to="/user/dashboard?tab=bounties"
        class="group bg-[#030712]/90 border border-slate-800 hover:border-amber-400/60 rounded-xl p-4 flex flex-col justify-between gap-3 no-underline transition-all"
      >
        <div class="space-y-2">
          <div class="flex items-center justify-between gap-2 font-mono text-[10px] font-extrabold">
            <span class="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-amber-300">
              {{ item.tag }}
            </span>
            <span class="text-slate-400">{{ item.difficulty }}</span>
          </div>
          <h3 class="text-sm font-bold text-white group-hover:text-amber-300 transition-colors m-0 leading-snug">
            {{ item.title }}
          </h3>
          <p class="text-xs text-slate-400 leading-relaxed m-0">
            {{ item.desc }}
          </p>
        </div>

        <div class="pt-3 border-t border-slate-800/80 flex items-center justify-between font-mono text-xs">
          <span class="text-amber-300 font-black">{{ item.rewardLabel }}</span>
          <span class="text-emerald-400 font-bold">{{ item.xpLabel }}</span>
        </div>
      </NuxtLink>
    </div>
  </section>
</template>