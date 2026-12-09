<script setup lang="ts">
import { ref, onMounted } from 'vue'
import DkpAdminShell from '~/components/admin/DkpAdminShell.vue'

definePageMeta({
  middleware: 'admin-only'
})

const stats = ref<any>(null)
const recentPosts = ref<any[]>([])
const isLoading = ref(true)

async function loadRedazioneData() {
  isLoading.value = true
  try {
    const [stRes, blRes]: any[] = await Promise.all([
      $dkpAdmin('/api/admin/stats').catch(() => null),
      $dkpAdmin('/api/admin/blog').catch(() => null)
    ])
    stats.value = stRes?.data || stRes || {}
    recentPosts.value = (blRes?.posts || blRes?.data || []).slice(0, 8)
  } finally {
    isLoading.value = false
  }
}

onMounted(loadRedazioneData)
</script>

<template>
  <DkpAdminShell
    title="Area Redazione & Editorial Desk"
    subtitle="Gestione articoli DKP Editorial Hub, bozze tecniche, revisione contenuti e invio Newsletter."
    badge="WORKSPACE REDAZIONE • v2.7.0"
    seo-title="Area Redazione — DKP v2.7"
  >
    <template #actions>
      <NuxtLink to="/admin/blog" class="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs font-mono no-underline">
        + Gestisci Articoli Blog
      </NuxtLink>
      <NuxtLink to="/admin/newsletter" class="px-4 py-2.5 rounded-xl bg-cyan-500/15 border border-cyan-400/50 text-cyan-300 font-bold text-xs font-mono no-underline">
        Invia Newsletter
      </NuxtLink>
    </template>

    <section class="grid grid-cols-1 sm:grid-cols-3 gap-4 font-mono">
      <div class="bg-dkp-card/95 border border-dkp-border rounded-2xl p-5">
        <div class="text-xs text-slate-400 uppercase">Articoli Pubblicati</div>
        <div class="text-3xl font-black text-emerald-400 mt-1">{{ stats?.blogPosts ?? recentPosts.length }}</div>
      </div>
      <div class="bg-dkp-card/95 border border-dkp-border rounded-2xl p-5">
        <div class="text-xs text-slate-400 uppercase">Iscritti Newsletter</div>
        <div class="text-3xl font-black text-cyan-400 mt-1">{{ stats?.subscribers ?? 'Attivi' }}</div>
      </div>
      <div class="bg-dkp-card/95 border border-dkp-border rounded-2xl p-5">
        <div class="text-xs text-slate-400 uppercase">Stato Editorial AI</div>
        <div class="text-xl font-black text-violet-300 mt-2">TRINITY SAFE-DIFF READY</div>
      </div>
    </section>

    <section class="bg-dkp-card/95 border border-dkp-border rounded-2xl p-6 card-glow space-y-4">
      <div class="flex items-center justify-between">
        <h2 class="text-lg font-extrabold text-white m-0">Ultimi Articoli in Redazione</h2>
        <NuxtLink to="/admin/blog" class="text-xs font-mono text-emerald-400 font-bold no-underline">
          Apri Editor Completo &rarr;
        </NuxtLink>
      </div>

      <div v-if="isLoading" class="text-xs font-mono text-slate-400 py-6 text-center">Caricamento articoli...</div>
      <div v-else-if="recentPosts.length === 0" class="text-xs font-mono text-slate-400 py-6 text-center">
        Nessun articolo caricato. Usa "Gestisci Articoli Blog" per creare la prossima pubblicazione.
      </div>
      <div v-else class="divide-y divide-slate-800/80 font-mono text-xs">
        <div v-for="p in recentPosts" :key="p.id || p.slug" class="py-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div class="text-white font-bold text-sm font-sans">{{ p.title }}</div>
            <div class="text-slate-400 text-[11px]">Slug: {{ p.slug }} &bull; Autore: @{{ p.author || 'redazione' }}</div>
          </div>
          <NuxtLink :to="`/blog/${p.slug}`" target="_blank" class="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-cyan-300 no-underline font-bold">
            Anteprima ↗
          </NuxtLink>
        </div>
      </div>
    </section>
  </DkpAdminShell>
</template>
