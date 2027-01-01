<!-- app/pages/features.vue -->
<script setup lang="ts">
import { ref, computed } from 'vue'
import DkpAdsWidget from '~/components/ads/DkpAdsWidget.vue'

useDkpSeo({
  title: 'Servizi SaaS, MCP Server & Developer Tools — DevKernelPulse v2.8.2',
  description:
    'Suite completa DevKernelPulse: server MCP dual-era (/api/mcp), SDK e CLI v2.8.2 (MIT), Sentinel Scan API, Nexus API Explorer, OpenUI Studio AI e Audit Ledger SHA-256.',
  type: 'website',
  canonicalPath: '/features'
})

interface ServiceItem {
  id: string
  category: 'saas' | 'free'
  icon: string
  badge: string
  tierLabel: 'SAAS' | 'SHOP' | 'PRO' | 'FREE'
  title: string
  description: string
  primaryTo: string
  primaryLabel: string
  secondaryTo?: string
  secondaryLabel?: string
  tone: 'emerald' | 'cyan' | 'violet' | 'amber'
}

const activeFilter = ref<'all' | 'saas' | 'free'>('all')

const servicesList: ServiceItem[] = [
  // === 1. SERVIZI SAAS, MCP, EXPLORER, SENTINEL & ECONOMIA DEVELOPER ===
  {
    id: 'mcp-server',
    category: 'saas',
    icon: '&#129309;',
    badge: 'MCP 2026-07-28 & 2025-11-25',
    tierLabel: 'SAAS',
    title: 'Dual-Era MCP Server & dkp-mcp Proxy',
    description:
      'Endpoint remoto POST /api/mcp (JSON-RPC 2.0, Authorization: Bearer dkp_live_...) con revisioni 2026-07-28 (server/discover + Streamable HTTP) e 2025-11-25 (initialize). Espone sentinel_scan_code e sentinel_graphrag_audit; proxy stdio locale via npx -y -p @devkernelpulse/cli dkp-mcp.',
    primaryTo: '/docs/cli-automation#mcp',
    primaryLabel: 'Configura dkp-mcp',
    secondaryTo: '/docs/api#mcp',
    secondaryLabel: 'Docs /api/mcp',
    tone: 'violet'
  },
  {
    id: 'nexus-api-explorer',
    category: 'saas',
    icon: '&#128268;',
    badge: 'LIVE AUTH PASSTHROUGH',
    tierLabel: 'SAAS',
    title: 'DKP Nexus API Explorer©',
    description:
      'Sandbox REST interattivo nel browser con Session Passthrough autenticato, auto-idratazione delle chiavi dkp_live_..., ispezione latenza in millisecondi, variabili ambiente e generazione snippet cURL/TypeScript.',
    primaryTo: '/tools/nexus-api-explorer',
    primaryLabel: 'Apri Nexus API Explorer',
    secondaryTo: '/docs/api',
    secondaryLabel: 'Docs API & MCP',
    tone: 'cyan'
  },
  {
    id: 'sentinel-network',
    category: 'saas',
    icon: '&#128737;&#65039;',
    badge: 'BEMYAGENT.md & SAST',
    tierLabel: 'SAAS',
    title: 'Sentinel Network© & SAST Vault Audit',
    description:
      'Rete multi-agente governata da contratto etico BEMYAGENT.md (DocKeeper, ArchGuard & SecuritySentinel) con audit statico CWE, rilevamento SQLi/XSS e attestati Scan Attestation SHA-256.',
    primaryTo: '/tools/sentinel-scan',
    primaryLabel: 'Avvia Sentinel Scan',
    secondaryTo: '/docs/BEMYAGENT.md',
    secondaryLabel: 'BEMYAGENT.md',
    tone: 'violet'
  },
  {
    id: 'openui-studio',
    category: 'saas',
    icon: '&#127912;',
    badge: 'OPENUI STUDIO AI',
    tierLabel: 'SAAS',
    title: 'OpenUI Studio AI',
    description:
      'Generatore neurale di interfacce moderne e componenti Tailwind/Vue con streaming in tempo reale (DKP Trinity), preview live e codice pronto per la produzione.',
    primaryTo: '/tools/openui-studio',
    primaryLabel: 'Apri OpenUI Studio',
    secondaryTo: '/docs/api',
    secondaryLabel: 'API Streaming',
    tone: 'violet'
  },
  {
    id: 'dkp-shop',
    category: 'saas',
    icon: '&#128179;',
    badge: 'API KEYS dkp_live_...',
    tierLabel: 'SHOP',
    title: 'DKP Shop & SaaS Plans',
    description:
      'Attiva piani Free, Pro ed Enterprise, genera chiavi API dkp_live_... con metering atomico Pure SQL (usage_count) e sblocca quote dedicate per tutti i servizi Gateway ed MCP.',
    primaryTo: '/shop',
    primaryLabel: 'Vai allo Shop SaaS',
    secondaryTo: '/settings',
    secondaryLabel: 'Gestisci API Keys',
    tone: 'amber'
  },
  {
    id: 'bounty-xp',
    category: 'saas',
    icon: '&#127919;',
    badge: 'UNIFIED XP LEDGER',
    tierLabel: 'PRO',
    title: 'Bounty Board & Unified XP Ledger',
    description:
      'Partecipa a sfide tecniche reali per guadagnare $PULSE e XP riconciliati in tempo reale su NeonDB (+150 blog, +100 vault, +50 thread) scalando i tier da Community Member a S-Tier Architect.',
    primaryTo: '/bounties',
    primaryLabel: 'Apri Bounty Board',
    secondaryTo: '/user/dashboard',
    secondaryLabel: 'Dashboard XP',
    tone: 'amber'
  },
  {
    id: 'dkp-sdk',
    category: 'saas',
    icon: '&#9881;&#65039;',
    badge: 'SDK/CLI v2.8.2 (MIT)',
    tierLabel: 'SAAS',
    title: '@devkernelpulse/sdk & API Gateway v2.8',
    description:
      'Client TypeScript/Node.js MIT (@devkernelpulse/sdk@2.8.2) e CLI (@devkernelpulse/cli@2.8.2) per integrare dkp.sentinel, dkp.openui, dkp.vault, dkp.ai e dkp.blog con autenticazione Bearer dkp_live_...',
    primaryTo: '/docs/sdk',
    primaryLabel: 'Guida SDK v2.8.2',
    secondaryTo: '/docs/api',
    secondaryLabel: 'Docs API & MCP',
    tone: 'emerald'
  },

  // === 2. DEVELOPER TOOLS GRATUITI & ECOSISTEMA COMMUNITY ===
  {
    id: 'sentinel-graphrag',
    category: 'free',
    icon: '&#129504;',
    badge: 'GRAPHRAG • ABSTAIN GATE',
    tierLabel: 'FREE',
    title: 'Sentinel GraphRAG (PulseGraph Engine)',
    description:
      'Audit pre-PR e security QA su grafo relazionale Pure SQL multi-tenant con citazioni SHA-256, Evidence Path, verdetti Sentinelle e gate anti-allucinazione ABSTAIN (maxHops 1 FREE, fino a 2 PRO/ENTERPRISE).',
    primaryTo: '/tools/sentinel-graphrag',
    primaryLabel: 'Apri Sentinel GraphRAG',
    secondaryTo: '/docs/api',
    secondaryLabel: 'API /v1/graphrag/query',
    tone: 'emerald'
  },
  {
    id: 'proof-of-code',
    category: 'free',
    icon: '&#128272;',
    badge: 'VAULT SHA-256 • +100 XP',
    tierLabel: 'FREE',
    title: 'Verifiable Hash-Chained Audit Ledger (Proof of Code)',
    description:
      'Notarizza codice, articoli e artefatti con catena crittografica SHA-256 concatenata su Neon PostgreSQL, Block Number, Merkle Root e verificatore pubblico istantaneo.',
    primaryTo: '/tools/proof-of-code',
    primaryLabel: 'Notarizza Codice',
    secondaryTo: '/nodes/n/blockchain-vault',
    secondaryLabel: 'Esplora Vault Ledger',
    tone: 'emerald'
  },
  {
    id: 'ai-repo-scanner',
    category: 'free',
    icon: '&#129302;',
    badge: 'GITHUB AI AUDIT',
    tierLabel: 'FREE',
    title: 'AI Repo Scanner',
    description:
      'Analizza repository GitHub pubblici per estrarre mappa architetturale, stack tecnologico, criticità delle dipendenze e suggerimenti di refactoring.',
    primaryTo: '/tools/ai-repo-scanner',
    primaryLabel: 'Analizza Repository',
    secondaryTo: '/tools',
    secondaryLabel: 'Tutti i Tools',
    tone: 'cyan'
  },
  {
    id: 'ai-code-scanner',
    category: 'free',
    icon: '&#128269;',
    badge: 'QUICK CODE AUDIT',
    tierLabel: 'FREE',
    title: 'AI Code Scanner',
    description:
      'Incolla snippet TypeScript, SQL, Python, Rust, Go o Solidity per individuare istantaneamente bug logici, query non parametrate e rischi di sicurezza.',
    primaryTo: '/tools/ai-scanner',
    primaryLabel: 'Scansiona Snippet',
    secondaryTo: '/tools/sentinel-scan',
    secondaryLabel: 'Audit Pro SAST',
    tone: 'cyan'
  },
  {
    id: 'terminal-shell',
    category: 'free',
    icon: '&#128187;',
    badge: 'IN-BROWSER CLI',
    tierLabel: 'FREE',
    title: 'Terminal Web Shell',
    description:
      'Interfaccia di comando interattiva integrata nel browser per ispezionare lo stato del kernel v2.8.0-PURE-SQL-NEXT, lanciare diagnostiche rapide e navigare l\'ecosistema.',
    primaryTo: '/tools/terminal',
    primaryLabel: 'Apri Web Shell',
    secondaryTo: '/status',
    secondaryLabel: 'Kernel Status',
    tone: 'emerald'
  },
  {
    id: 'cli-toolkit',
    category: 'free',
    icon: '&#9889;',
    badge: 'MIT v2.8.2 • NODE >= 18',
    tierLabel: 'FREE',
    title: 'DKP CLI (@devkernelpulse/cli) & MCP Proxy',
    description:
      'Pacchetto MIT v2.8.2 con comandi reali dkp (status, scan, notarize <file> [--publish]) e proxy stdio hardened dkp-mcp: HTTPS obbligatorio, redirect 3xx rifiutati e blocco override host/flag da .env locale.',
    primaryTo: '/tools/cli-toolkit',
    primaryLabel: 'Esplora CLI Toolkit',
    secondaryTo: '/docs/cli-automation',
    secondaryLabel: 'Docs CLI & MCP',
    tone: 'cyan'
  },
  {
    id: 'nodes-ecosystem',
    category: 'free',
    icon: '&#127795;',
    badge: '10 MACRO-NODI & 9 LINGUE',
    tierLabel: 'FREE',
    title: 'DKP Talks Hub, Safe-Diff AI & Cross-Share',
    description:
      'Albero gerarchico a 10 Macro-Nodi, revisione editoriale DKP AI Nexus Safe-Diff, agenti Sentinel DocKeeper/ArchGuard e condivisione cross-network su 7 canali.',
    primaryTo: '/nodes',
    primaryLabel: 'Esplora i 10 Macro-Nodi',
    secondaryTo: '/roadmap',
    secondaryLabel: 'Roadmap 2027',
    tone: 'violet'
  }
]

const saasServices = computed(() => servicesList.filter((s) => s.category === 'saas'))
const freeTools = computed(() => servicesList.filter((s) => s.category === 'free'))
</script>

<template>
  <DkpLayout
    title="Servizi SaaS & Developer Tools"
    subtitle="Suite completa v2.8.0-PURE-SQL-NEXT / Packages v2.8.2 (MIT): MCP Server, Nexus API Explorer, Sentinel Network & Tools Gratuiti"
    :hide-section-header="true"
    :show-sidebar-ads="false"
  >
    <div class="max-w-7xl mx-auto py-8 pb-24 px-4 sm:px-6 flex flex-col gap-10">
      <!-- HERO HEADER & FILTRI RAPIDI -->
      <section class="bg-[#080e1e] border border-cyan-500/30 rounded-3xl p-6 sm:p-10 text-center relative overflow-hidden shadow-[0_20px_50px_rgba(0,0,0,0.65)]">
        <div class="flex flex-wrap items-center justify-center gap-2 mb-4">
          <span class="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 font-mono text-xs font-extrabold uppercase tracking-wider">
            <span>&#9889;</span> Kernel v2.8.0-PURE-SQL-NEXT
          </span>
          <span class="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/15 border border-cyan-500/35 text-cyan-300 font-mono text-xs font-extrabold uppercase tracking-wider">
            <span>&#128230;</span> SDK &amp; CLI v2.8.2 (MIT)
          </span>
          <span class="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-violet-500/15 border border-violet-500/35 text-violet-300 font-mono text-xs font-extrabold uppercase tracking-wider">
            <span>&#128737;&#65039;</span> MCP /api/mcp &amp; Sentinel Network©
          </span>
        </div>

        <h1 class="text-2xl sm:text-4xl font-black text-white tracking-tight m-0">
          Servizi SaaS, AI Sentinels &amp; <span class="text-cyan-300">Developer Tools Gratuiti</span>
        </h1>

        <p class="text-slate-300 text-sm sm:text-base max-w-3xl mx-auto mt-3 mb-7 leading-relaxed">
          Dal server remoto <strong class="text-violet-300">MCP dual-era (<code>/api/mcp</code>)</strong> e il testing autenticato nel <strong class="text-cyan-300">DKP Nexus API Explorer©</strong>
          fino al <strong class="text-emerald-400">Verifiable Hash-Chained Audit Ledger</strong>, ai pacchetti MIT <strong class="text-cyan-200">v2.8.2</strong> e alla suite gratuita per developer.
        </p>

        <!-- BARRA FILTRI & LINK RECIPROCI RAPIDI -->
        <div class="flex flex-wrap items-center justify-center gap-2.5 font-mono">
          <button
            type="button"
            @click="activeFilter = 'all'"
            :class="[
              'px-4 py-2 rounded-xl text-xs font-extrabold border transition-all cursor-pointer',
              activeFilter === 'all'
                ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400 shadow-[0_0_16px_rgba(34,211,238,0.2)]'
                : 'bg-[#020617] text-slate-300 border-slate-800 hover:border-cyan-500/40'
            ]"
          >
            Tutti i Servizi ({{ servicesList.length }})
          </button>

          <button
            type="button"
            @click="activeFilter = 'saas'"
            :class="[
              'px-4 py-2 rounded-xl text-xs font-extrabold border transition-all cursor-pointer',
              activeFilter === 'saas'
                ? 'bg-violet-500/20 text-violet-200 border-violet-400 shadow-[0_0_16px_rgba(139,92,246,0.2)]'
                : 'bg-[#020617] text-slate-300 border-slate-800 hover:border-violet-500/40'
            ]"
          >
            SaaS, MCP &amp; AI ({{ saasServices.length }})
          </button>

          <button
            type="button"
            @click="activeFilter = 'free'"
            :class="[
              'px-4 py-2 rounded-xl text-xs font-extrabold border transition-all cursor-pointer',
              activeFilter === 'free'
                ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400 shadow-[0_0_16px_rgba(16,185,129,0.2)]'
                : 'bg-[#020617] text-slate-300 border-slate-800 hover:border-emerald-500/40'
            ]"
          >
            Tools Gratuiti &amp; Vault ({{ freeTools.length }})
          </button>

          <span class="hidden sm:inline text-slate-700 mx-1">|</span>

          <NuxtLink
            to="/tools/nexus-api-explorer"
            class="px-4 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-300 text-xs font-extrabold no-underline transition-all"
          >
            &#128268; Lancia Nexus Explorer
          </NuxtLink>

          <NuxtLink
            to="/settings"
            class="px-4 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-xs font-extrabold no-underline transition-all"
          >
            &#128273; API Keys &amp; Settings
          </NuxtLink>
        </div>
      </section>

      <!-- SEZIONE 1: SERVIZI SAAS, MCP, EXPLORER & AI -->
      <section v-if="activeFilter === 'all' || activeFilter === 'saas'" class="flex flex-col gap-5">
        <div class="flex flex-wrap items-center justify-between gap-2 px-1">
          <div class="flex items-center gap-2.5">
            <span class="w-2.5 h-2.5 rounded-full bg-cyan-400"></span>
            <h2 class="text-lg sm:text-xl font-black text-white m-0">
              Servizi SaaS, MCP Server, Nexus Explorer© &amp; Sentinel Network©
            </h2>
          </div>
          <span class="text-xs font-mono text-amber-300 font-bold">
            MCP /api/mcp &bull; Sentinel SAST &bull; OpenUI &bull; SDK/CLI v2.8.2 (MIT)
          </span>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 auto-rows-fr">
          <article
            v-for="item in saasServices"
            :key="item.id"
            class="h-full flex flex-col justify-between bg-[#080e1e] rounded-2xl p-6 border transition-all duration-200 hover:-translate-y-1 shadow-[0_14px_34px_rgba(0,0,0,0.48)]"
            :class="{
              'border-emerald-500/35 hover:border-emerald-400': item.tone === 'emerald',
              'border-cyan-500/35 hover:border-cyan-400': item.tone === 'cyan',
              'border-violet-500/35 hover:border-violet-400': item.tone === 'violet',
              'border-amber-500/35 hover:border-amber-400': item.tone === 'amber'
            }"
          >
            <div class="flex flex-col gap-3">
              <div class="flex items-center justify-between gap-2">
                <span class="text-2xl" v-html="item.icon"></span>
                <div class="flex items-center gap-1.5">
                  <span
                    class="text-[10px] font-mono font-extrabold px-2 py-0.5 rounded-md border"
                    :class="{
                      'bg-emerald-500/15 text-emerald-300 border-emerald-500/35': item.tone === 'emerald',
                      'bg-cyan-500/15 text-cyan-300 border-cyan-500/35': item.tone === 'cyan',
                      'bg-violet-500/15 text-violet-300 border-violet-500/35': item.tone === 'violet',
                      'bg-amber-500/15 text-amber-300 border-amber-500/35': item.tone === 'amber'
                    }"
                  >
                    {{ item.badge }}
                  </span>
                  <span class="text-[10px] font-mono font-black px-2 py-0.5 rounded-md bg-slate-900 text-amber-300 border border-amber-500/30">
                    {{ item.tierLabel }}
                  </span>
                </div>
              </div>

              <h3
                class="text-lg font-extrabold m-0"
                :class="{
                  'text-emerald-300': item.tone === 'emerald',
                  'text-cyan-300': item.tone === 'cyan',
                  'text-violet-300': item.tone === 'violet',
                  'text-amber-300': item.tone === 'amber'
                }"
              >
                {{ item.title }}
              </h3>

              <p class="text-slate-300 text-xs sm:text-sm leading-relaxed m-0">
                {{ item.description }}
              </p>
            </div>

            <!-- LINK RECIPROCI -->
            <div class="pt-4 mt-5 border-t border-slate-800/80 flex items-center justify-between gap-2 font-mono text-xs">
              <NuxtLink
                :to="item.primaryTo"
                class="inline-flex items-center gap-1.5 font-extrabold no-underline transition-colors"
                :class="{
                  'text-emerald-400 hover:text-emerald-300': item.tone === 'emerald',
                  'text-cyan-400 hover:text-cyan-300': item.tone === 'cyan',
                  'text-violet-400 hover:text-violet-300': item.tone === 'violet',
                  'text-amber-400 hover:text-amber-300': item.tone === 'amber'
                }"
              >
                <span>{{ item.primaryLabel }}</span>
                <span>&rarr;</span>
              </NuxtLink>

              <NuxtLink
                v-if="item.secondaryTo && item.secondaryLabel"
                :to="item.secondaryTo"
                class="px-2.5 py-1 rounded-lg bg-[#020617] border border-slate-800 hover:border-slate-600 text-[11px] text-slate-300 hover:text-white font-bold no-underline transition-colors"
              >
                {{ item.secondaryLabel }}
              </NuxtLink>
            </div>
          </article>
        </div>
      </section>

      <!-- SEZIONE 2: DEVELOPER TOOLS GRATUITI & ECOSISTEMA -->
      <section v-if="activeFilter === 'all' || activeFilter === 'free'" class="flex flex-col gap-5">
        <div class="flex flex-wrap items-center justify-between gap-2 px-1">
          <div class="flex items-center gap-2.5">
            <span class="w-2.5 h-2.5 rounded-full bg-emerald-400"></span>
            <h2 class="text-lg sm:text-xl font-black text-white m-0">
              Developer Tools Gratuiti &amp; Verifiable Hash-Chained Audit Ledger
            </h2>
          </div>
          <span class="text-xs font-mono text-emerald-400 font-bold">
            100% Accessibili &bull; Pure SQL &amp; SHA-256 Vault
          </span>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 auto-rows-fr">
          <article
            v-for="item in freeTools"
            :key="item.id"
            class="h-full flex flex-col justify-between bg-[#080e1e] rounded-2xl p-6 border transition-all duration-200 hover:-translate-y-1 shadow-[0_14px_34px_rgba(0,0,0,0.48)]"
            :class="{
              'border-emerald-500/35 hover:border-emerald-400': item.tone === 'emerald',
              'border-cyan-500/35 hover:border-cyan-400': item.tone === 'cyan',
              'border-violet-500/35 hover:border-violet-400': item.tone === 'violet',
              'border-amber-500/35 hover:border-amber-400': item.tone === 'amber'
            }"
          >
            <div class="flex flex-col gap-3">
              <div class="flex items-center justify-between gap-2">
                <span class="text-2xl" v-html="item.icon"></span>
                <div class="flex items-center gap-1.5">
                  <span
                    class="text-[10px] font-mono font-extrabold px-2 py-0.5 rounded-md border"
                    :class="{
                      'bg-emerald-500/15 text-emerald-300 border-emerald-500/35': item.tone === 'emerald',
                      'bg-cyan-500/15 text-cyan-300 border-cyan-500/35': item.tone === 'cyan',
                      'bg-violet-500/15 text-violet-300 border-violet-500/35': item.tone === 'violet',
                      'bg-amber-500/15 text-amber-300 border-amber-500/35': item.tone === 'amber'
                    }"
                  >
                    {{ item.badge }}
                  </span>
                  <span class="text-[10px] font-mono font-black px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-300 border border-emerald-500/30">
                    {{ item.tierLabel }}
                  </span>
                </div>
              </div>

              <h3
                class="text-lg font-extrabold m-0"
                :class="{
                  'text-emerald-300': item.tone === 'emerald',
                  'text-cyan-300': item.tone === 'cyan',
                  'text-violet-300': item.tone === 'violet',
                  'text-amber-300': item.tone === 'amber'
                }"
              >
                {{ item.title }}
              </h3>

              <p class="text-slate-300 text-xs sm:text-sm leading-relaxed m-0">
                {{ item.description }}
              </p>
            </div>

            <!-- LINK RECIPROCI -->
            <div class="pt-4 mt-5 border-t border-slate-800/80 flex items-center justify-between gap-2 font-mono text-xs">
              <NuxtLink
                :to="item.primaryTo"
                class="inline-flex items-center gap-1.5 font-extrabold no-underline transition-colors"
                :class="{
                  'text-emerald-400 hover:text-emerald-300': item.tone === 'emerald',
                  'text-cyan-400 hover:text-cyan-300': item.tone === 'cyan',
                  'text-violet-400 hover:text-violet-300': item.tone === 'violet',
                  'text-amber-400 hover:text-amber-300': item.tone === 'amber'
                }"
              >
                <span>{{ item.primaryLabel }}</span>
                <span>&rarr;</span>
              </NuxtLink>

              <NuxtLink
                v-if="item.secondaryTo && item.secondaryLabel"
                :to="item.secondaryTo"
                class="px-2.5 py-1 rounded-lg bg-[#020617] border border-slate-800 hover:border-slate-600 text-[11px] text-slate-300 hover:text-white font-bold no-underline transition-colors"
              >
                {{ item.secondaryLabel }}
              </NuxtLink>
            </div>
          </article>
        </div>
      </section>

      <!-- BARRA NAVIGAZIONE RECIPROCA ECOSISTEMA -->
      <nav
        aria-label="Collegamenti rapidi ecosistema"
        class="bg-[#080e1e] border border-slate-800 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3 font-mono text-xs"
      >
        <div class="flex flex-wrap items-center gap-2">
          <NuxtLink to="/docs/cli-automation#mcp" class="px-3 py-1.5 rounded-xl bg-[#020617] border border-violet-500/35 text-violet-300 font-bold no-underline hover:border-violet-400">
            MCP /api/mcp
          </NuxtLink>
          <NuxtLink to="/tools/nexus-api-explorer" class="px-3 py-1.5 rounded-xl bg-[#020617] border border-cyan-500/35 text-cyan-300 font-bold no-underline hover:border-cyan-400">
            Nexus API Explorer©
          </NuxtLink>
          <NuxtLink to="/nodes/n/blockchain-vault" class="px-3 py-1.5 rounded-xl bg-[#020617] border border-emerald-500/35 text-emerald-300 font-bold no-underline hover:border-emerald-400">
            Verifiable Hash-Chained Audit Ledger
          </NuxtLink>
          <NuxtLink to="/shop" class="px-3 py-1.5 rounded-xl bg-[#020617] border border-amber-500/35 text-amber-300 font-bold no-underline hover:border-amber-400">
            Shop &amp; Chiavi dkp_live_...
          </NuxtLink>
          <NuxtLink to="/docs/sdk" class="px-3 py-1.5 rounded-xl bg-[#020617] border border-cyan-500/35 text-cyan-300 font-bold no-underline hover:border-cyan-400">
            Docs SDK v2.8.2
          </NuxtLink>
        </div>

        <NuxtLink to="/roadmap" class="text-emerald-300 hover:text-cyan-300 font-extrabold no-underline">
          Roadmap 2027 &amp; Vision 3.0 &rarr;
        </NuxtLink>
      </nav>
    </div>

    <DkpAdsWidget
      placement="feedInline"
      layout="horizontal"
      :limit="3"
      :show-advertise-link="true"
    />
  </DkpLayout>
</template>