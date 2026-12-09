<script setup lang="ts">
import { ref, onMounted } from 'vue'
import DkpAdminShell from '~/components/admin/DkpAdminShell.vue'

definePageMeta({
  middleware: 'admin-only'
})

const diag = ref<any>(null)
const isLoading = ref(true)

async function loadModData() {
  isLoading.value = true
  try {
    diag.value = await $dkpAdmin('/api/admin/diagnostic').catch(() => null)
  } finally {
    isLoading.value = false
  }
}

onMounted(loadModData)
</script>

<template>
  <DkpAdminShell
    title="Area Moderazione & Community Trust"
    subtitle="Supervisione discussioni nei 10 Macro-Nodi, commenti tecnici, segnalazioni e Sentinel Network."
    badge="WORKSPACE MODERATORE • v2.7.0"
    seo-title="Area Moderazione — DKP v2.7"
  >
    <template #actions>
      <NuxtLink to="/admin/nodes" class="px-4 py-2.5 rounded-xl bg-violet-500 hover:bg-violet-400 text-white font-extrabold text-xs font-mono no-underline">
        Modera Nodi &amp; Thread
      </NuxtLink>
      <NuxtLink to="/admin/sentinels" class="px-4 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-400/50 text-emerald-300 font-bold text-xs font-mono no-underline">
        Console Sentinels
      </NuxtLink>
    </template>

    <section class="grid grid-cols-1 sm:grid-cols-3 gap-4 font-mono">
      <div class="bg-dkp-card/95 border border-dkp-border rounded-2xl p-5">
        <div class="text-xs text-slate-400 uppercase">Thread Attivi (node_posts)</div>
        <div class="text-3xl font-black text-violet-400 mt-1">{{ diag?.counts?.threads ?? '—' }}</div>
      </div>
      <div class="bg-dkp-card/95 border border-dkp-border rounded-2xl p-5">
        <div class="text-xs text-slate-400 uppercase">Macro-Nodi Attivi</div>
        <div class="text-3xl font-black text-cyan-400 mt-1">{{ diag?.counts?.nodes ?? '—' }}</div>
      </div>
      <div class="bg-dkp-card/95 border border-dkp-border rounded-2xl p-5">
        <div class="text-xs text-slate-400 uppercase">Sentinel Guard</div>
        <div class="text-xl font-black text-emerald-400 mt-2">BEMYAGENT.md ACTIVE</div>
      </div>
    </section>

    <section class="bg-dkp-card/95 border border-dkp-border rounded-2xl p-6 card-glow space-y-4">
      <h2 class="text-lg font-extrabold text-white m-0">Strumenti Rapidi di Moderazione</h2>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4 font-mono text-xs">
        <NuxtLink to="/admin/nodes" class="p-4 rounded-xl bg-[#050914] border border-slate-800 hover:border-violet-400 no-underline space-y-1">
          <div class="text-violet-300 font-extrabold text-sm">💬 Gestione Thread &amp; Commenti Nodi</div>
          <p class="text-slate-400 font-sans m-0">Fissa in alto (Pin), blocca thread (Lock) o rimuovi contenuti non conformi alle Linee Guida.</p>
        </NuxtLink>
        <NuxtLink to="/admin/sentinels" class="p-4 rounded-xl bg-[#050914] border border-slate-800 hover:border-emerald-400 no-underline space-y-1">
          <div class="text-emerald-300 font-extrabold text-sm">🛡️ Ruflo &amp; Autonomous Sentinels</div>
          <p class="text-slate-400 font-sans m-0">Ispeziona gli interventi di DocKeeper, ArchGuard, SecuritySentinel e la blacklist IP.</p>
        </NuxtLink>
      </div>
    </section>
  </DkpAdminShell>
</template>
