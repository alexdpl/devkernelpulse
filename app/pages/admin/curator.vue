<script setup lang="ts">
import { ref, onMounted } from 'vue'
import DkpAdminShell from '~/components/admin/DkpAdminShell.vue'

definePageMeta({
  middleware: 'admin-only'
})

const diag = ref<any>(null)

onMounted(async () => {
  diag.value = await $dkpAdmin('/api/admin/diagnostic').catch(() => null)
})
</script>

<template>
  <DkpAdminShell
    title="Area Ecosystem Curator"
    subtitle="Cura delle opportunità Tech Jobs, sfide Bounty $PULSE, flussi Crawler AI e progetti della community."
    badge="WORKSPACE CURATOR • v2.7.0"
    seo-title="Area Curator — DKP v2.7"
  >
    <template #actions>
      <NuxtLink to="/admin/bounties" class="px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-extrabold text-xs font-mono no-underline">
        Gestisci Bounties
      </NuxtLink>
      <NuxtLink to="/admin/jobs" class="px-4 py-2.5 rounded-xl bg-amber-500/15 border border-amber-400/50 text-amber-300 font-bold text-xs font-mono no-underline">
        Gestisci Tech Jobs
      </NuxtLink>
    </template>

    <section class="grid grid-cols-1 sm:grid-cols-3 gap-4 font-mono">
      <div class="bg-dkp-card/95 border border-dkp-border rounded-2xl p-5">
        <div class="text-xs text-slate-400 uppercase">Tech Stories Indicizzate</div>
        <div class="text-3xl font-black text-cyan-400 mt-1">{{ diag?.counts?.stories ?? '—' }}</div>
      </div>
      <div class="bg-dkp-card/95 border border-dkp-border rounded-2xl p-5">
        <div class="text-xs text-slate-400 uppercase">Thread Community</div>
        <div class="text-3xl font-black text-emerald-400 mt-1">{{ diag?.counts?.threads ?? '—' }}</div>
      </div>
      <div class="bg-dkp-card/95 border border-dkp-border rounded-2xl p-5">
        <div class="text-xs text-slate-400 uppercase">Crawler AI Engine</div>
        <div class="text-xl font-black text-amber-300 mt-2">PURE-SQL PIPELINE</div>
      </div>
    </section>

    <section class="bg-dkp-card/95 border border-dkp-border rounded-2xl p-6 card-glow grid grid-cols-1 md:grid-cols-3 gap-4 font-mono text-xs">
      <NuxtLink to="/admin/bounties" class="p-4 rounded-xl bg-[#050914] border border-slate-800 hover:border-cyan-400 no-underline space-y-1">
        <div class="text-cyan-300 font-extrabold text-sm">🎯 Bounty Board &amp; Reward</div>
        <p class="text-slate-400 font-sans m-0">Approva nuove sfide tecniche, valida soluzioni e assegna premi in XP e $PULSE.</p>
      </NuxtLink>
      <NuxtLink to="/admin/jobs" class="p-4 rounded-xl bg-[#050914] border border-slate-800 hover:border-amber-400 no-underline space-y-1">
        <div class="text-amber-300 font-extrabold text-sm">💼 Tech Jobs Board</div>
        <p class="text-slate-400 font-sans m-0">Verifica annunci di lavoro developer, stack tecnologico e trasparenza compensation.</p>
      </NuxtLink>
      <NuxtLink to="/admin/crawler" class="p-4 rounded-xl bg-[#050914] border border-slate-800 hover:border-emerald-400 no-underline space-y-1">
        <div class="text-emerald-300 font-extrabold text-sm">🤖 Crawler AI &amp; Feed</div>
        <p class="text-slate-400 font-sans m-0">Monitora le fonti tecniche esterne e l'arricchimento semantico AI del feed.</p>
      </NuxtLink>
    </section>
  </DkpAdminShell>
</template>
