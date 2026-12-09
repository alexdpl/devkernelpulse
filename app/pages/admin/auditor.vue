<script setup lang="ts">
import { ref, onMounted } from 'vue'
import DkpAdminShell from '~/components/admin/DkpAdminShell.vue'

definePageMeta({
  middleware: 'admin-only'
})

const diag = ref<any>(null)
const isLoading = ref(true)

async function refreshAudit() {
  isLoading.value = true
  try {
    diag.value = await $dkpAdmin(`/api/admin/diagnostic?_t=${Date.now()}`).catch(() => null)
  } finally {
    isLoading.value = false
  }
}

onMounted(refreshAudit)
</script>

<template>
  <DkpAdminShell
    title="Area Security, Vault & Compliance Auditor"
    subtitle="Verifica telemetria NeonDB Pure SQL, latenza API Gateway, integrità SHA-256 Vault e log Sentinel."
    badge="WORKSPACE AUDITOR • v2.7.0"
    seo-title="Area Auditor — DKP v2.7"
  >
    <template #actions>
      <button type="button" @click="refreshAudit" class="px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-xs font-mono cursor-pointer">
        Esegui Audit Live
      </button>
      <NuxtLink to="/admin/diagnostic" class="px-4 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-400/50 text-emerald-300 font-bold text-xs font-mono no-underline">
        Diagnostica Completa
      </NuxtLink>
    </template>

    <section class="grid grid-cols-1 sm:grid-cols-4 gap-4 font-mono">
      <div class="bg-dkp-card/95 border border-dkp-border rounded-2xl p-4">
        <div class="text-[11px] text-slate-400 uppercase">Neon DB Status</div>
        <div class="text-xl font-black text-emerald-400 mt-1">{{ diag?.dbStatus || 'CHECKING...' }}</div>
        <div class="text-[11px] text-slate-500 mt-1">Latenza: {{ diag?.latencyMs ?? '—' }} ms</div>
      </div>
      <div class="bg-dkp-card/95 border border-dkp-border rounded-2xl p-4">
        <div class="text-[11px] text-slate-400 uppercase">Tabelle Pure SQL</div>
        <div class="text-xl font-black text-cyan-400 mt-1">{{ diag?.tablesCount ?? '—' }}</div>
        <div class="text-[11px] text-slate-500 mt-1">Schema public attivo</div>
      </div>
      <div class="bg-dkp-card/95 border border-dkp-border rounded-2xl p-4">
        <div class="text-[11px] text-slate-400 uppercase">Brevo Mail Key</div>
        <div class="text-xl font-black mt-1" :class="diag?.runtime?.hasBrevoKey ? 'text-emerald-400' : 'text-amber-400'">
          {{ diag?.runtime?.hasBrevoKey ? 'CONFIGURED' : 'MISSING' }}
        </div>
        <div class="text-[11px] text-slate-500 mt-1">SMTP / API Relay</div>
      </div>
      <div class="bg-dkp-card/95 border border-dkp-border rounded-2xl p-4">
        <div class="text-[11px] text-slate-400 uppercase">OpenRouter AI Key</div>
        <div class="text-xl font-black mt-1" :class="diag?.runtime?.hasOpenRouterKey ? 'text-emerald-400' : 'text-amber-400'">
          {{ diag?.runtime?.hasOpenRouterKey ? 'CONFIGURED' : 'MISSING' }}
        </div>
        <div class="text-[11px] text-slate-500 mt-1">Trinity AI Gateway</div>
      </div>
    </section>

    <section class="bg-dkp-card/95 border border-dkp-border rounded-2xl p-6 card-glow grid grid-cols-1 md:grid-cols-3 gap-4 font-mono text-xs">
      <NuxtLink to="/admin/diagnostic" class="p-4 rounded-xl bg-[#050914] border border-slate-800 hover:border-sky-400 no-underline space-y-1">
        <div class="text-sky-300 font-extrabold text-sm">🩺 Telemetria &amp; Health Check</div>
        <p class="text-slate-400 font-sans m-0">Ispeziona memoria RSS/Heap, uptime Cloud Run, tabelle PostgreSQL e chiavi segrete.</p>
      </NuxtLink>
      <NuxtLink to="/admin/api-gateway" class="p-4 rounded-xl bg-[#050914] border border-slate-800 hover:border-cyan-400 no-underline space-y-1">
        <div class="text-cyan-300 font-extrabold text-sm">🔑 API Gateway &amp; Rate Limits</div>
        <p class="text-slate-400 font-sans m-0">Audit delle chiavi dkp_live_..., quote mensili e log delle chiamate REST.</p>
      </NuxtLink>
      <NuxtLink to="/nodes/n/blockchain-vault" class="p-4 rounded-xl bg-[#050914] border border-slate-800 hover:border-emerald-400 no-underline space-y-1">
        <div class="text-emerald-300 font-extrabold text-sm">🔐 Registro SHA-256 Vault</div>
        <p class="text-slate-400 font-sans m-0">Verifica pubblica della catena crittografica Proof of Code su n/blockchain-vault.</p>
      </NuxtLink>
    </section>
  </DkpAdminShell>
</template>
