<!-- app/pages/docs/index.vue -->
<script setup lang="ts">
import DkpHomeTelemetry from '~/components/DkpHomeTelemetry.vue'
import DkpAdsWidget from '~/components/ads/DkpAdsWidget.vue'
import RoadmapProgress from '~/components/RoadmapProgress.vue'

useDkpSeo({
  title: 'Documentazione - DevKernelPulse Kernel v2.8 (SDK/CLI v2.8.2)',
  description: 'Documentazione ufficiale di DevKernelPulse: API Gateway, server MCP (/api/mcp), @devkernelpulse/cli v2.8.2 (MIT), @devkernelpulse/sdk v2.8.2 (MIT) ed ecosistema.',
  type: 'website',
  canonicalPath: '/docs'
})
</script>

<template>
<DkpHomeTelemetry />
  <DkpLayout
    title="Documentazione Tecnica"
    subtitle="Indice completo guide, API, MCP, SDK, CLI ed ecosistema"
    :show-sidebar-ads="true"
  >
    <div class="bg-dkp-card/95 border border-dkp-border rounded-2xl p-6 sm:p-8 space-y-6 card-glow">
      <h2 class="text-2xl font-extrabold text-white m-0">Indice della Documentazione</h2>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <NuxtLink to="/docs/api" class="bg-[#050914] border border-slate-800 hover:border-cyan-400/60 rounded-xl p-4 no-underline">
          <div class="font-bold text-white mb-1">API &amp; Gateway</div>
          <p class="text-xs text-slate-300 m-0">Endpoint REST/Nitro, POST /api/mcp, autenticazione Bearer e payload JSON.</p>
        </NuxtLink>
        <NuxtLink to="/docs/cli-automation#mcp" class="bg-[#050914] border border-violet-500/40 hover:border-violet-300 rounded-xl p-4 no-underline">
          <div class="font-bold text-violet-300 mb-1">MCP Server &amp; dkp-mcp Proxy</div>
          <p class="text-xs text-slate-300 m-0">POST /api/mcp (Bearer dkp_live_...), revisioni 2026-07-28 / 2025-11-25, tool sentinel_scan_code e sentinel_graphrag_audit, header MCP-Protocol-Version, Mcp-Method, Mcp-Name.</p>
        </NuxtLink>
        <NuxtLink to="/tools/sentinel-graphrag" class="bg-[#050914] border border-emerald-500/40 hover:border-emerald-300 rounded-xl p-4 no-underline">
          <div class="font-bold text-emerald-300 mb-1">🧠 Sentinel GraphRAG (PulseGraph Engine)</div>
          <p class="text-xs text-slate-300 m-0">Query su grafo Pure SQL multi-tenant con citazioni SHA-256, Evidence Path, verdetti Sentinelle e gate ABSTAIN.</p>
        </NuxtLink>
        <NuxtLink to="/tools/nexus-api-explorer" class="bg-[#050914] border border-cyan-500/40 hover:border-cyan-300 rounded-xl p-4 no-underline">
          <div class="font-bold text-cyan-300 mb-1">⚡ Nexus API Explorer (Live Playground)</div>
          <p class="text-xs text-slate-300 m-0">Esegui richieste reali contro il Gateway v2.8, ispeziona rate-limit ed esporta snippet.</p>
        </NuxtLink>
        <NuxtLink to="/docs/cli-automation" class="bg-[#050914] border border-slate-800 hover:border-cyan-400/60 rounded-xl p-4 no-underline">
          <div class="font-bold text-white mb-1">CLI &amp; Automation (v2.8.2 MIT)</div>
          <p class="text-xs text-slate-300 m-0">@devkernelpulse/cli: comandi reali status, scan, notarize e proxy dkp-mcp con guardrail HTTPS.</p>
        </NuxtLink>
        <NuxtLink to="/docs/sdk" class="bg-[#050914] border border-slate-800 hover:border-cyan-400/60 rounded-xl p-4 no-underline">
          <div class="font-bold text-white mb-1">SDK &amp; Integrazioni (v2.8.2 MIT)</div>
          <p class="text-xs text-slate-300 m-0">@devkernelpulse/sdk: client TypeScript/Node.js per Sentinel, Vault, Blog, AI e OpenUI.</p>
        </NuxtLink>
        <NuxtLink to="/docs/ecosystem" class="bg-[#050914] border border-slate-800 hover:border-cyan-400/60 rounded-xl p-4 no-underline md:col-span-2">
          <div class="font-bold text-white mb-1">Architettura Ecosistema</div>
          <p class="text-xs text-slate-300 m-0">Dettagli su Pure SQL, Sentinel AI, BEMYAGENT.md e Proof of Code Vault.</p>
        </NuxtLink>
      </div>
      <RoadmapProgress />
    </div>
    <!-- CIRCUITO DKP ADS + ACQUISTA SPAZIO (ORIZZONTALE) -->
    <DkpAdsWidget
      placement="feedInline"
      layout="horizontal"
      :limit="3"
      :show-advertise-link="true"
    />
  </DkpLayout>
</template>