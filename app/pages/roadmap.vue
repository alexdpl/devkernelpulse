<!-- app/pages/roadmap.vue -->
<script setup lang="ts">
import { computed } from 'vue'
import { roadmapMilestones, type RoadmapMilestone } from '~/data/roadmap'
import DkpAdsWidget from '~/components/ads/DkpAdsWidget.vue'

useDkpSeo({
  title: 'Roadmap 2027 & Changelog (Kernel v2.8 / Packages v2.8.2) - DevKernelPulse',
  description: 'Roadmap 2027 e Changelog DevKernelPulse: server MCP dual-era (/api/mcp), SDK/CLI v2.8.2 (MIT), Sentinel GraphRAG, Mail Nexus e Vision 3.0.',
  type: 'website',
  canonicalPath: '/roadmap'
})

const { data: roadmapRes } = await useFetch<any>('/api/roadmap', {
  default: () => ({ overallCompletion: 74, completion: 74, milestones: roadmapMilestones })
})

const milestones = computed<RoadmapMilestone[]>(() => {
  const list = roadmapRes.value?.milestones
  return Array.isArray(list) && list.length > 0 ? list : roadmapMilestones
})

const overallCompletion = computed<number>(() => {
  const val = roadmapRes.value?.overallCompletion ?? roadmapRes.value?.completion
  return typeof val === 'number' && !Number.isNaN(val) ? Math.max(0, Math.min(100, Math.round(val))) : 74
})

const changelogBlocks = [
  {
    area: 'Open-Core MIT Packages (v2.8.2) & Dual-Era MCP Server',
    badge: 'LIVE • v2.8.2 MIT',
    items: [
      'Endpoint remoto POST /api/mcp (JSON-RPC 2.0, Authorization: Bearer dkp_live_..., 401 senza token) con supporto revisioni 2026-07-28 (server/discover + header Streamable HTTP MCP-Protocol-Version, Mcp-Method, Mcp-Name) e legacy 2025-11-25 (initialize).',
      'Tool read-only esposti: sentinel_scan_code (SAST; con useAi=true invia fino a 6.000 caratteri a OpenRouter) e sentinel_graphrag_audit (read-only su corpus pubblico dkp_public; telemetria in dkp_graph_runs).',
      'Rilascio @devkernelpulse/sdk@2.8.2 (MIT) e @devkernelpulse/cli@2.8.2 (MIT, Node >= 18.0.0) con binari dkp (status, scan, notarize <file> [--publish]) e proxy stdio hardened dkp-mcp (HTTPS obbligatorio, redirect 3xx rifiutati, blocco override host/flag da .env locale).'
    ]
  },
  {
    area: 'Sentinel GraphRAG (PulseGraph Engine)',
    badge: 'LIVE • PURE SQL',
    items: [
      'Motore GraphRAG multi-tenant su Neon PostgreSQL (search_tsv GIN + WITH RECURSIVE bidirezionale, schema pgvector pronto) senza Neo4j o Pinecone.',
      'Output OpenUI Studio ad allowlist chiusa (7 componenti tipizzati): Verdetti Sentinelle, citazioni verificabili SHA-256, Evidence Path e gate anti-allucinazione ABSTAIN.',
      'API commerciale POST /api/v1/graphrag/query dietro API Gateway 1x scrypt (Cache-Control: no-store, maxHops clampato per tier) e demo pubblica su /tools/sentinel-graphrag.'
    ]
  },
  {
    area: 'DKP Ai Nexus© Safe-Diff & Undo Engine',
    badge: 'PATCHED & VERIFIED',
    items: [
      'Algoritmo LCS Word-Diff granulare con guardrail anti-troncamento e protezione strutturale su blocchi codice, liste, link, immagini e tabelle.',
      'Undo/Redo Stack deterministico (Ctrl+Z / Ctrl+Y) su tutte le trasformazioni AI e fix grammaticali, più rendering corretto delle liste puntate e numerate in Zen Mode.'
    ]
  },
  {
    area: 'Albero Gerarchico Nodi & Sub-Nodi (Parent -> Children)',
    badge: 'PURE SQL TREE',
    items: [
      'Riordino semantico della tabella nodes su PostgreSQL con risoluzione deterministica dei nodi orfani, controllo anti-ciclo padre-figlio e API dedicata /api/nodes/tree.',
      'Gestione Accordion interattiva in Admin (/admin/nodes) con azioni dirette [Modifica], [Elimina], [+ Sub] sincronizzate istantaneamente con l\'hub pubblico /nodes.'
    ]
  },
  {
    area: 'Knowledge Dependabot (DocKeeper & ArchGuard)',
    badge: 'AUTONOMOUS RBAC',
    items: [
      'Sentinel DocKeeper (@sentinel_dockeeper) scansiona semanticamente i code block di Blog e Forum segnalando librerie obsolete e immagini EOL con commenti tecnici mirati.',
      'Sentinel ArchGuard (@sentinel_archguard) verifica sicurezza SQL/DOM-XSS e pattern Nuxt/Nitro/Drizzle sotto isolamento RBAC Pure SQL (can_modify_core_db = FALSE).'
    ]
  },
  {
    area: 'Verifiable Hash-Chained Audit Ledger Unificato',
    badge: 'VAULT-v2.8.0',
    items: [
      'Endpoint /api/vault/ledger unificato su Editorial Blog, Forum Thread e Developer Tools con Block Number, Previous Hash, Merkle Root e verificatore live su n/blockchain-vault.',
      'Notarizzazione SHA-256 integrata sia da browser che tramite SDK (@devkernelpulse/sdk@2.8.2) e CLI (dkp notarize <file> [--publish]).'
    ]
  },
  {
    area: 'OpenUI Studio AI & BEMYAGENT.md',
    badge: 'SAAS + TTEV',
    items: [
      'Streaming Tailwind/HTML in OpenUI Studio con audit automatico Sentinel e sigillo Scan Attestation (SHA-256).',
      'Integrazione workspace BEMYAGENT.md e telemetria TTEV / Sentinelle accessibile anche via SDK (dkp.openui.bemyAgentWorkspace).'
    ]
  },
  {
    area: 'DKP Shop, Stripe & Ads Network v2.8.0',
    badge: 'MONETIZATION',
    items: [
      'Checkout Stripe Checkout + Webhook idempotente con rilascio License Key (DKP-...) e chiavi SaaS per Sentinel, OpenUI + BEMYAGENT e Vault Packs.',
      'Unificazione circuito Ads su 3 modelli (Visualizzazioni, Click, Ibrido) sincronizzati con la dashboard personale I Miei Link & Ads (/user/ads).'
    ]
  },
  {
    area: 'DKP Mail Nexus© 2.8.0 & Pulsebot',
    badge: 'DUAL-PROVIDER',
    items: [
      'Adapter unificato IMailProvider con Resend API (Sentinel Network, alert critici) e Brevo (Newsletter Double Opt-In, autoresponder) con webhook idempotente su PostgreSQL.',
      'Sentinella guardiana Pulsebot (BEMYAGENT.md) per audit build, dipendenze, sicurezza chiavi .env e gate CI/CD Playwright.'
    ]
  }
]
</script>

<template>
  <DkpLayout
    title="Roadmap 2027 & Changelog"
    subtitle="Milestone completate, rilascio v2.8.2 (MIT + MCP) e piano strategico 2027"
    :show-sidebar-ads="true"
  >
    <div class="space-y-6">
      <!-- HERO STATO AVANZAMENTO -->
      <div class="bg-dkp-card border border-dkp-border rounded-xl p-6 card-glow space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="text-xs font-mono font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-1 rounded">
              LIVE &bull; KERNEL v2.8.0-PURE-SQL-NEXT
            </span>
            <span class="text-xs font-mono font-bold text-cyan-300 bg-cyan-500/10 border border-cyan-500/30 px-2.5 py-1 rounded">
              PACKAGES v2.8.2 (MIT) &bull; MCP /api/mcp
            </span>
            <span class="text-xs font-mono text-purple-300 bg-purple-500/10 border border-purple-500/30 px-2.5 py-1 rounded">
              BEMYAGENT.md + PULSEBOT ACTIVE
            </span>
          </div>
          <span class="font-mono text-xs text-dkp-muted">
            Avanzamento Roadmap Globale: <strong class="text-emerald-400">{{ overallCompletion }}%</strong>
          </span>
        </div>

        <h2 class="text-2xl font-extrabold text-dkp-text m-0">
          Kernel v2.8 Pure SQL, Pacchetti MIT v2.8.2 &amp; Roadmap 2027
        </h2>
        <p class="text-dkp-muted text-sm leading-relaxed m-0">
          L'ecosistema opera su <strong>Nuxt 4 (Nitro Server Engine)</strong>, query SQL parametrizzate su Neon PostgreSQL, server remoto <strong>MCP dual-era (<code>POST /api/mcp</code>)</strong>, client open-core <strong><code>@devkernelpulse/sdk@2.8.2</code></strong> e <strong><code>@devkernelpulse/cli@2.8.2</code></strong> (<code>dkp</code>, <code>dkp-mcp</code>) sotto licenza <code>MIT</code>, cinque Sentinelle autonome e Mail Nexus dual-provider.
        </p>

        <div class="w-full h-2.5 bg-dkp-bg border border-dkp-border rounded-full overflow-hidden">
          <div
            class="h-full bg-gradient-to-r from-emerald-400 via-cyan-400 to-purple-400 transition-all duration-500"
            :style="{ width: `${overallCompletion}%` }"
          />
        </div>
      </div>

      <!-- CHANGELOG RILASCIO ATTIVO -->
      <div class="bg-dkp-card border border-emerald-500/30 rounded-xl p-6 card-glow space-y-4">
        <div class="flex items-center justify-between flex-wrap gap-2 border-b border-dkp-border pb-3">
          <h3 class="text-lg font-extrabold text-dkp-text m-0 font-mono">
            Changelog Ufficiale &bull; Kernel v2.8.0-PURE-SQL-NEXT / Packages v2.8.2
          </h3>
          <span class="text-[11px] font-mono text-emerald-400">VERIFIED &amp; DEPLOYED</span>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div
            v-for="(block, bIdx) in changelogBlocks"
            :key="block.area"
            :class="[
              'bg-dkp-bg border rounded-lg p-4 space-y-2.5',
              bIdx === 0 ? 'md:col-span-2 border-cyan-500/40' : 'border-dkp-border'
            ]"
          >
            <div class="flex items-center justify-between gap-2 flex-wrap">
              <h4 class="text-sm font-bold text-dkp-accent m-0">{{ block.area }}</h4>
              <span
                :class="[
                  'text-[10px] font-mono font-bold px-2 py-0.5 rounded border',
                  bIdx === 0
                    ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35'
                    : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                ]"
              >
                {{ block.badge }}
              </span>
            </div>
            <ul class="text-xs text-dkp-muted space-y-1.5 pl-4 list-disc m-0 leading-relaxed">
              <li v-for="(item, idx) in block.items" :key="idx">{{ item }}</li>
            </ul>
          </div>
        </div>
      </div>

      <!-- TRAIETTORIA STRATEGICA 2027 -->
      <div class="bg-[#090d16] border border-violet-500/35 rounded-xl p-6 card-glow space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <h3 class="text-lg font-extrabold text-white m-0 font-mono">
            Traiettoria Strategica 2027 &bull; Ruflo Multi-Agent &amp; Vision 3.0
          </h3>
          <span class="text-[11px] font-mono font-extrabold px-2.5 py-1 rounded bg-violet-500/15 text-violet-300 border border-violet-500/40">
            ROADMAP 2027
          </span>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div class="bg-[#020420] border border-cyan-500/30 rounded-xl p-4 space-y-2">
            <div class="text-xs font-mono font-extrabold text-cyan-300">Q1 2027 &bull; ORCHESTRAZIONE RUFLO &amp; MCP</div>
            <p class="text-xs text-slate-300 leading-relaxed m-0">
              Consolidamento della release <code>v2.8.2</code> e avvio dell'<strong>Orchestrazione AI Nativa</strong> ispirata a <strong>Ruflo</strong> sul <strong>Sentinel Network©</strong> per coordinare in parallelo <code>DocKeeper</code>, <code>ArchGuard</code> e <code>SecuritySentinel</code> tramite <code>@devkernelpulse/sdk@2.8.2</code>, <code>POST /api/mcp</code>, <code>dkp-mcp</code> e chiavi <code>dkp_live_...</code>.
            </p>
          </div>

          <div class="bg-[#020420] border border-emerald-500/30 rounded-xl p-4 space-y-2">
            <div class="text-xs font-mono font-extrabold text-emerald-400">Q2 2027 &bull; DKP VISION 3.0</div>
            <p class="text-xs text-slate-300 leading-relaxed m-0">
              Evoluzione verso una piattaforma <strong>autonoma, auto-manutenente e auto-protetta</strong>: verifica continua dei contenuti tecnici, difesa attiva zero-trust e attestazione crittografica end-to-end sotto governance <code>BEMYAGENT.md</code>.
            </p>
          </div>

          <div class="bg-[#020420] border border-violet-500/30 rounded-xl p-4 space-y-2">
            <div class="text-xs font-mono font-extrabold text-violet-300">H2 2027 &bull; PGVECTOR &amp; ENTERPRISE SCALE</div>
            <p class="text-xs text-slate-300 leading-relaxed m-0">
              Attivazione progressiva della ricerca ibrida <strong><code>pgvector</code></strong> su <strong>Sentinel GraphRAG</strong>, ampliamento dei workflow MCP certificati e integrazioni CI/CD multi-repository tramite <code>@devkernelpulse/cli</code>.
            </p>
          </div>
        </div>
      </div>

      <!-- TIMELINE MILESTONE COMPLETA -->
      <div class="space-y-4">
        <div
          v-for="m in milestones"
          :key="m.id"
          class="bg-dkp-card border border-dkp-border rounded-xl p-5 card-glow space-y-3"
        >
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2 flex-wrap">
              <span class="font-mono text-xs font-bold px-2.5 py-0.5 rounded bg-dkp-bg border border-dkp-border text-dkp-text">
                {{ m.quarter }} &bull; {{ m.version }}
              </span>
              <span
                :class="[
                  'font-mono text-[11px] font-bold px-2.5 py-0.5 rounded border uppercase',
                  m.status === 'completed'
                    ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                    : m.status === 'in-progress'
                      ? 'bg-cyan-500/10 text-cyan-300 border-cyan-500/30'
                      : 'bg-slate-800/70 text-slate-300 border-slate-700'
                ]"
              >
                {{ m.status === 'completed' ? 'Completato' : m.status === 'in-progress' ? 'In Corso' : 'In Arrivo' }} ({{ m.progress }}%)
              </span>
            </div>
          </div>

          <h3 class="text-lg font-bold text-dkp-text m-0">{{ m.phaseTitle }}</h3>
          <p class="text-sm text-dkp-muted m-0 leading-relaxed">{{ m.description }}</p>

          <ul class="text-xs text-dkp-muted space-y-1 pl-4 list-disc m-0 font-mono">
            <li v-for="(feat, fIdx) in m.features" :key="fIdx">{{ feat }}</li>
          </ul>
        </div>
      </div>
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