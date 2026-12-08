<script setup lang="ts">
import { ref, onMounted } from 'vue'
import DkpAdminShell from '~/components/admin/DkpAdminShell.vue'

definePageMeta({
  middleware: 'admin-only'
})

const isLoading = ref(true)
const permissions = ref<any[]>([])
const bots = ref<any[]>([])
const scans = ref<any[]>([])
const sentinelLogs = ref<any[]>([])
const shadowbannedUsers = ref<any[]>([])
const totals = ref({
  scansTotal: 0,
  docKeeperFindings: 0,
  archGuardFindings: 0,
  autoCommentsPublished: 0
})

const statusBanner = ref<{ ok: boolean; text: string } | null>(null)
const savingRole = ref('')
const isBatchRunning = ref(false)
const isSendingReport = ref(false)

// Ruflo Swarm Orchestrator Console State
const rufloMode = ref<'sandbox' | 'live_thread' | 'live_blog'>('sandbox')
const rufloTargetType = ref<'repository' | 'thread' | 'blog' | 'api_endpoint'>('repository')
const rufloApiKey = ref('')
const rufloPayload = ref(
  "import { executePureSql } from './server/utils/db'\n// Verifica compatibilita DKP Kernel v2.6.7 Pure SQL + BEMYAGENT.md\nconst query = sql`SELECT id, title FROM node_posts WHERE status = 'published' LIMIT 10`;"
)
const isRufloRunning = ref(false)
const rufloReport = ref<any>(null)
const rufloAuditedTitle = ref('')

// Sandbox & Target Scanner (Knowledge Dependabot)
const scanMode = ref<'snippet' | 'forum' | 'blog'>('snippet')
const sandboxTitle = ref('Test Migrazione Stack Nuxt + Node')
const sandboxContent = ref(
  "```ts\nimport moment from 'moment'\nimport fetch from 'node-fetch'\n\nconst res = await db.execute(`SELECT * FROM users WHERE id = ${userId}`)\nelement.innerHTML = userInput\n```"
)
const targetThreadId = ref('')
const targetBlogSlug = ref('')
const publishAutoComment = ref(true)
const isScanning = ref(false)
const liveResult = ref<any>(null)

async function loadAllSentinelData() {
  isLoading.value = true
  try {
    const [depRes, netRes]: any[] = await Promise.all([
      $dkpAdmin('/api/admin/dependabot', { query: { _t: Date.now() } }).catch(() => null),
      $dkpAdmin('/api/admin/sentinels', { query: { _t: Date.now() } }).catch(() => null)
    ])

    if (depRes?.success) {
      permissions.value = depRes.permissions || []
      scans.value = depRes.scans || []
      if (depRes.totals) totals.value = depRes.totals
    }

    if (netRes?.success) {
      bots.value = netRes.sentinels || []
      sentinelLogs.value = netRes.logs || []
      shadowbannedUsers.value = netRes.shadowbannedUsers || []
    }
  } catch (err: any) {
    statusBanner.value = { ok: false, text: err?.data?.statusMessage || 'Errore caricamento Sentinel & Ruflo Network.' }
  } finally {
    isLoading.value = false
  }
}

async function runRufloSwarm() {
  isRufloRunning.value = true
  statusBanner.value = null
  try {
    const body =
      rufloMode.value === 'sandbox'
        ? {
            action: 'ruflo_swarm',
            targetType: rufloTargetType.value,
            payload: rufloPayload.value,
            dkpLiveApiKey: rufloApiKey.value.trim() || undefined
          }
        : {
            action: 'ruflo_live_audit',
            liveSource: rufloMode.value === 'live_blog' ? 'blog' : 'thread',
            dkpLiveApiKey: rufloApiKey.value.trim() || undefined
          }

    const res: any = await $dkpAdmin('/api/admin/sentinels', {
      method: 'POST',
      body
    })

    if (res?.report) {
      rufloReport.value = res.report
      rufloAuditedTitle.value = res.auditedTitle || 'Swarm Task'
    }
    statusBanner.value = {
      ok: Boolean(res?.report?.consensusPassed ?? res?.success),
      text: res?.message || 'Esecuzione Ruflo Swarm completata.'
    }
    await loadAllSentinelData()
  } catch (err: any) {
    statusBanner.value = {
      ok: false,
      text: err?.data?.statusMessage || 'Errore durante esecuzione Ruflo Swarm.'
    }
  } finally {
    isRufloRunning.value = false
  }
}

function copyHash(hash: string) {
  if (typeof navigator !== 'undefined' && navigator.clipboard) {
    navigator.clipboard.writeText(hash).catch(() => null)
    statusBanner.value = { ok: true, text: `Hash SHA-256 copiato: ${hash.slice(0, 20)}...` }
  }
}

async function revokeShadowban(userId: number) {
  try {
    const res: any = await $dkpAdmin('/api/admin/sentinels', {
      method: 'POST',
      body: { action: 'unban', userId }
    })
    statusBanner.value = { ok: true, text: res?.message || 'Shadowban revocato.' }
    await loadAllSentinelData()
  } catch (err: any) {
    statusBanner.value = { ok: false, text: err?.data?.statusMessage || 'Errore revoca shadowban.' }
  }
}

async function saveRolePermissions(perm: any) {
  savingRole.value = perm.roleKey
  statusBanner.value = null
  try {
    const res: any = await $dkpAdmin('/api/admin/dependabot', {
      method: 'POST',
      body: {
        action: 'update_permissions',
        ...perm
      }
    })
    statusBanner.value = { ok: true, text: res?.message || 'Permessi aggiornati su NeonDB.' }
  } catch (err: any) {
    statusBanner.value = { ok: false, text: err?.data?.statusMessage || 'Errore salvataggio permessi.' }
  } finally {
    savingRole.value = ''
  }
}

async function runLiveScan() {
  isScanning.value = true
  statusBanner.value = null
  liveResult.value = null
  try {
    const payload =
      scanMode.value === 'snippet'
        ? {
            action: 'scan_snippet',
            title: sandboxTitle.value,
            content: sandboxContent.value
          }
        : {
            action: 'scan_target',
            targetType: scanMode.value,
            threadId: Number(targetThreadId.value || 0),
            blogSlug: targetBlogSlug.value.trim(),
            autoComment: publishAutoComment.value
          }

    const res: any = await $dkpAdmin('/api/admin/dependabot', {
      method: 'POST',
      body: payload
    })
    liveResult.value = res?.result || null
    statusBanner.value = { ok: true, text: res?.message || 'Scansione completata.' }
    await loadAllSentinelData()
  } catch (err: any) {
    statusBanner.value = { ok: false, text: err?.data?.statusMessage || 'Errore durante la scansione.' }
  } finally {
    isScanning.value = false
  }
}

async function runBatchAudit() {
  isBatchRunning.value = true
  statusBanner.value = null
  try {
    const res: any = await $dkpAdmin('/api/admin/dependabot', {
      method: 'POST',
      body: { action: 'run_batch_audit' }
    })
    statusBanner.value = { ok: true, text: res?.message || 'Audit batch completato.' }
    await loadAllSentinelData()
  } catch (err: any) {
    statusBanner.value = { ok: false, text: err?.data?.statusMessage || 'Errore audit batch.' }
  } finally {
    isBatchRunning.value = false
  }
}

async function sendSentinelMailReport() {
  isSendingReport.value = true
  statusBanner.value = null
  try {
    const res: any = await $dkpAdmin('/api/admin/sentinels', {
      method: 'POST',
      body: { action: 'run_sweep' }
    })
    statusBanner.value = {
      ok: Boolean(res?.success),
      text: res?.message || 'Report Sentinel inviato nella casella Admin Mail.'
    }
    await loadAllSentinelData()
  } catch (err: any) {
    statusBanner.value = {
      ok: false,
      text: err?.data?.statusMessage || 'Errore invio report Sentinel in Admin Mail.'
    }
  } finally {
    isSendingReport.value = false
  }
}

onMounted(loadAllSentinelData)
</script>

<template>
  <DkpAdminShell
    title="Ruflo Swarm & Sentinel Network©"
    subtitle="Orchestrazione Multi-Agente Parallela (DocKeeper, ArchGuard, SecuritySentinel), Consenso Bizantino 3/3 e Knowledge Dependabot."
    badge="DKP-RUFLO-BRIDGE v2.7 • PURE-SQL & SHA-256 VAULT"
  >
    <template #actions>
      <button
        type="button"
        @click="sendSentinelMailReport"
        :disabled="isSendingReport"
        class="px-4 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/60 text-cyan-200 font-extrabold cursor-pointer disabled:opacity-50"
      >
        {{ isSendingReport ? 'Invio Report...' : 'Invia Report Sentinel in Mail' }}
      </button>
      <button
        type="button"
        @click="runBatchAudit"
        :disabled="isBatchRunning"
        class="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold cursor-pointer disabled:opacity-50"
      >
        {{ isBatchRunning ? 'Audit in corso...' : 'Audit Retroattivo Blog & Forum' }}
      </button>
      <button
        type="button"
        @click="loadAllSentinelData"
        class="px-3.5 py-2 rounded-xl bg-[#030712] border border-slate-700 text-cyan-300 font-bold cursor-pointer"
      >
        Aggiorna
      </button>
    </template>

    <div class="space-y-6 font-mono">
      <!-- Banner Esito -->
      <div
        v-if="statusBanner"
        :class="statusBanner.ok ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300' : 'bg-rose-500/15 border-rose-500/50 text-rose-300'"
        class="p-4 rounded-2xl border text-xs font-bold flex items-center justify-between"
      >
        <span>{{ statusBanner.text }}</span>
        <button type="button" @click="statusBanner = null" class="underline cursor-pointer">Chiudi</button>
      </div>

      <!-- 4 KPI -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div class="bg-dkp-card/95 border border-cyan-500/35 rounded-2xl p-5 card-glow">
          <div class="text-[10px] uppercase text-cyan-300 font-bold">Scansioni Semantiche</div>
          <div class="text-3xl font-extrabold text-white mt-1">{{ totals.scansTotal }}</div>
          <div class="text-[10px] text-slate-400 mt-1">Code block &amp; manifest analizzati</div>
        </div>

        <div class="bg-dkp-card/95 border border-amber-500/35 rounded-2xl p-5 card-glow">
          <div class="text-[10px] uppercase text-amber-300 font-bold">DocKeeper Findings</div>
          <div class="text-3xl font-extrabold text-amber-300 mt-1">{{ totals.docKeeperFindings }}</div>
          <div class="text-[10px] text-slate-400 mt-1">Dipendenze obsolete / API legacy</div>
        </div>

        <div class="bg-dkp-card/95 border border-violet-500/35 rounded-2xl p-5 card-glow">
          <div class="text-[10px] uppercase text-violet-300 font-bold">ArchGuard Findings</div>
          <div class="text-3xl font-extrabold text-violet-300 mt-1">{{ totals.archGuardFindings }}</div>
          <div class="text-[10px] text-slate-400 mt-1">Pattern architetturali &amp; doc</div>
        </div>

        <div class="bg-dkp-card/95 border border-emerald-500/35 rounded-2xl p-5 card-glow">
          <div class="text-[10px] uppercase text-emerald-300 font-bold">Auto-Commenti Pubblicati</div>
          <div class="text-3xl font-extrabold text-emerald-400 mt-1">{{ totals.autoCommentsPublished }}</div>
          <div class="text-[10px] text-slate-400 mt-1">Forum Threads &amp; Editorial Blog</div>
        </div>
      </div>

      <!-- 0. RUFLO v2.7 SWARM ORCHESTRATOR CONSOLE -->
      <section class="bg-dkp-card/95 border border-emerald-500/40 rounded-2xl p-6 card-glow space-y-5">
        <div class="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div class="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-[10px] font-extrabold mb-2">
              <span class="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
              RUFLO MULTI-AGENT SWARM • QUORUM 3/3 • BEMYAGENT LOCKED
            </div>
            <h2 class="text-xl font-extrabold text-white font-display m-0">
              0. DKP-Ruflo-Bridge v2.7 — Orchestrazione Swarm Live
            </h2>
            <p class="text-xs text-slate-400 font-sans m-0 mt-1">
              Esegue in parallelo i 3 nodi Sentinel (<code>DocKeeper</code>, <code>ArchGuard</code>, <code>SecuritySentinel</code>), verifica il consenso Bizantino e genera prove crittografiche SHA-256 pronte per il Vault Ledger.
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <button
              type="button"
              @click="rufloMode = 'sandbox'"
              :class="rufloMode === 'sandbox' ? 'bg-emerald-400 text-slate-950 font-extrabold' : 'bg-[#030712] text-slate-300 border border-slate-800'"
              class="px-3 py-1.5 rounded-xl text-xs cursor-pointer"
            >
              Payload Sandbox
            </button>
            <button
              type="button"
              @click="rufloMode = 'live_thread'"
              :class="rufloMode === 'live_thread' ? 'bg-cyan-400 text-slate-950 font-extrabold' : 'bg-[#030712] text-slate-300 border border-slate-800'"
              class="px-3 py-1.5 rounded-xl text-xs cursor-pointer"
            >
              Ultimo Thread Live DB
            </button>
            <button
              type="button"
              @click="rufloMode = 'live_blog'"
              :class="rufloMode === 'live_blog' ? 'bg-violet-400 text-slate-950 font-extrabold' : 'bg-[#030712] text-slate-300 border border-slate-800'"
              class="px-3 py-1.5 rounded-xl text-xs cursor-pointer"
            >
              Ultimo Articolo Live DB
            </button>
          </div>
        </div>

        <!-- Topologia 3 Agenti Paralleli -->
        <div class="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div class="bg-[#050914] border border-amber-500/35 rounded-xl p-3.5">
            <div class="flex items-center justify-between">
              <span class="font-extrabold text-amber-300">NODE 01 • DocKeeper</span>
              <span class="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px]">ONLINE</span>
            </div>
            <p class="text-[11px] text-slate-400 font-sans m-0 mt-1">
              Rilevamento librerie EOL (moment, request, var) e migrazione ESM / Node 22 LTS.
            </p>
          </div>

          <div class="bg-[#050914] border border-violet-500/35 rounded-xl p-3.5">
            <div class="flex items-center justify-between">
              <span class="font-extrabold text-violet-300">NODE 02 • ArchGuard</span>
              <span class="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px]">ONLINE</span>
            </div>
            <p class="text-[11px] text-slate-400 font-sans m-0 mt-1">
              Enforcement DKP Kernel v2.6.7 Pure SQL, prevenzione SQL concatenation ed endpoint legacy.
            </p>
          </div>

          <div class="bg-[#050914] border border-cyan-500/35 rounded-xl p-3.5">
            <div class="flex items-center justify-between">
              <span class="font-extrabold text-cyan-300">NODE 03 • SecuritySentinel</span>
              <span class="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px]">ONLINE</span>
            </div>
            <p class="text-[11px] text-slate-400 font-sans m-0 mt-1">
              Scansione SAST, leak detection token/chiavi, verifica <code>dkp_live_</code> e SHA-256 Vault Proof.
            </p>
          </div>
        </div>

        <!-- Input Swarm -->
        <div class="grid grid-cols-1 lg:grid-cols-3 gap-3 text-xs">
          <div v-if="rufloMode === 'sandbox'">
            <label class="block text-[10px] uppercase text-slate-400 font-bold mb-1">Target Type</label>
            <select v-model="rufloTargetType" class="w-full px-3.5 py-2.5 rounded-xl border text-xs">
              <option value="repository">repository (Kernel / PR Audit)</option>
              <option value="thread">thread (DKP Talks)</option>
              <option value="blog">blog (Editorial Article)</option>
              <option value="api_endpoint">api_endpoint (Gateway Route)</option>
            </select>
          </div>

          <div :class="rufloMode === 'sandbox' ? 'lg:col-span-2' : 'lg:col-span-3'">
            <label class="block text-[10px] uppercase text-slate-400 font-bold mb-1">
              Opzionale: Chiave API Gateway (<code>dkp_live_...</code>) per test autenticazione Swarm
            </label>
            <input
              v-model="rufloApiKey"
              type="text"
              placeholder="dkp_live_... (lascia vuoto per esecuzione interna Admin)"
              class="w-full px-3.5 py-2.5 rounded-xl border text-xs"
            />
          </div>
        </div>

        <div v-if="rufloMode === 'sandbox'">
          <label class="block text-[10px] uppercase text-slate-400 font-bold mb-1">
            Payload / Codice da sottoporre ai 3 Agenti Ruflo
          </label>
          <textarea
            v-model="rufloPayload"
            rows="4"
            placeholder="Incolla codice, query SQL o payload API..."
            class="w-full px-3.5 py-2.5 rounded-xl border text-xs font-mono"
          ></textarea>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            @click="runRufloSwarm"
            :disabled="isRufloRunning"
            class="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-400 hover:opacity-95 text-slate-950 text-xs font-extrabold cursor-pointer disabled:opacity-50 shadow-[0_0_18px_rgba(16,185,129,0.25)]"
          >
            {{ isRufloRunning ? 'Esecuzione Swarm in corso...' : 'Lancia Ruflo Swarm (3 Agenti Paralleli)' }}
          </button>

          <span class="text-[11px] text-slate-400">
            Contract: <strong class="text-emerald-300">BEMYAGENT.md</strong> &bull; Core DB Write: <strong class="text-rose-400">LOCKED</strong>
          </span>
        </div>

        <!-- Output Report Swarm -->
        <div v-if="rufloReport" class="bg-[#050914] border border-cyan-500/40 rounded-2xl p-5 space-y-4 text-xs">
          <div class="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800">
            <div class="flex flex-wrap items-center gap-2">
              <span
                :class="rufloReport.consensusPassed ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50' : 'bg-rose-500/20 text-rose-300 border-rose-400/50'"
                class="px-3 py-1 rounded-lg border font-extrabold"
              >
                {{ rufloReport.consensusPassed ? 'CONSENSUS 3/3 PASSED' : 'CONSENSUS CRITICAL BLOCK' }}
              </span>
              <span class="text-cyan-300 font-bold">{{ rufloReport.orchestrator }}</span>
              <span class="text-slate-400">Task: <code>{{ rufloReport.taskId }}</code></span>
              <span v-if="rufloAuditedTitle" class="text-slate-300">({{ rufloAuditedTitle }})</span>
            </div>

            <div class="flex items-center gap-3 text-[11px]">
              <span :class="rufloReport.authenticatedViaLiveKey ? 'text-emerald-300' : 'text-amber-300'" class="font-bold">
                {{ rufloReport.authenticatedViaLiveKey ? 'LIVE KEY VERIFIED' : 'PUBLIC / ADMIN MODE' }}
              </span>
              <span class="text-slate-300 font-bold">{{ rufloReport.totalDurationMs }} ms</span>
            </div>
          </div>

          <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div
              v-for="f in rufloReport.findings"
              :key="f.agent"
              class="bg-[#030712] border border-slate-800 rounded-xl p-4 space-y-2.5 flex flex-col justify-between"
            >
              <div class="space-y-2">
                <div class="flex items-center justify-between gap-2">
                  <span class="font-extrabold text-white text-sm">{{ f.agent }}</span>
                  <span
                    :class="
                      f.severity === 'critical'
                        ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                        : f.severity === 'warning'
                          ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                          : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    "
                    class="px-2 py-0.5 rounded border text-[10px] font-extrabold uppercase"
                  >
                    {{ f.severity }}
                  </span>
                </div>

                <p class="text-slate-200 font-sans text-xs m-0 leading-relaxed">{{ f.summary }}</p>
                <p class="text-cyan-300 font-sans text-[11px] m-0">{{ f.recommendation }}</p>
              </div>

              <div class="pt-2 border-t border-slate-800/80 space-y-1.5 text-[10px]">
                <div class="flex items-center justify-between text-slate-400">
                  <span>BEMYAGENT: <strong class="text-emerald-400">{{ f.bemyAgentCompliant ? 'PASS' : 'FAIL' }}</strong></span>
                  <span>{{ f.latencyMs }} ms</span>
                </div>
                <button
                  type="button"
                  @click="copyHash(f.vaultProofHash)"
                  class="w-full text-left px-2 py-1 rounded bg-slate-900/90 hover:bg-slate-800 text-emerald-300 truncate cursor-pointer border border-slate-800"
                  title="Clicca per copiare SHA-256 Vault Proof"
                >
                  SHA256: {{ f.vaultProofHash }}
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- 1. MATRICE RUOLI E PERMESSI NEL DB (sentinel_role_permissions) -->
      <section class="bg-dkp-card/95 border border-dkp-border rounded-2xl p-6 card-glow space-y-4">
        <div>
          <h2 class="text-lg font-extrabold text-white font-display m-0">
            1. Ruoli &amp; Permessi Dedicati nel DB (Pure SQL RBAC)
          </h2>
          <p class="text-xs text-slate-400 font-sans m-0 mt-1">
            Configurazione persistente su <code>sentinel_role_permissions</code> e <code>users.role</code>. Nessuna Sentinel dispone di permessi distruttivi sul core DB (<code>can_modify_core_db = FALSE</code>).
          </p>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div
            v-for="perm in permissions"
            :key="perm.roleKey"
            :class="perm.roleKey === 'sentinel_dockeeper' ? 'border-amber-500/40' : 'border-violet-500/40'"
            class="bg-[#050914] border rounded-2xl p-5 space-y-4"
          >
            <div class="flex items-start justify-between gap-3">
              <div>
                <div class="flex items-center gap-2">
                  <span
                    :class="perm.roleKey === 'sentinel_dockeeper' ? 'bg-amber-500/15 text-amber-300 border-amber-400/50' : 'bg-violet-500/15 text-violet-300 border-violet-400/50'"
                    class="px-2.5 py-0.5 rounded-lg border text-[10px] font-extrabold uppercase"
                  >
                    ROLE: {{ perm.roleKey }}
                  </span>
                  <span class="px-2 py-0.5 rounded bg-slate-900 text-slate-300 text-[10px]">
                    @{{ perm.botUsername }}
                  </span>
                </div>
                <h3 class="text-base font-extrabold text-white font-display m-0 mt-2">{{ perm.displayName }}</h3>
                <p class="text-xs text-slate-400 font-sans m-0 mt-1">{{ perm.specialty }}</p>
              </div>

              <label class="inline-flex items-center gap-2 text-xs font-bold text-emerald-300 cursor-pointer shrink-0">
                <input v-model="perm.isEnabled" type="checkbox" class="accent-emerald-400 w-4 h-4" />
                <span>Attiva</span>
              </label>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs pt-2 border-t border-slate-800/80">
              <label class="flex items-center gap-2 text-slate-200 cursor-pointer">
                <input v-model="perm.canParseCodeBlocks" type="checkbox" class="accent-cyan-400" />
                <span>Parse Code Blocks</span>
              </label>
              <label class="flex items-center gap-2 text-slate-200 cursor-pointer">
                <input v-model="perm.canDetectObsoleteDeps" type="checkbox" class="accent-amber-400" />
                <span>Detect Obsolete Deps</span>
              </label>
              <label class="flex items-center gap-2 text-slate-200 cursor-pointer">
                <input v-model="perm.canInspectArchitecture" type="checkbox" class="accent-violet-400" />
                <span>Inspect Architecture</span>
              </label>
              <label class="flex items-center gap-2 text-slate-200 cursor-pointer">
                <input v-model="perm.canSuggestDocUpdates" type="checkbox" class="accent-cyan-400" />
                <span>Suggest Updated Docs</span>
              </label>
              <label class="flex items-center gap-2 text-slate-200 cursor-pointer">
                <input v-model="perm.canAutoCommentThreads" type="checkbox" class="accent-emerald-400" />
                <span>Auto-Comment Threads</span>
              </label>
              <label class="flex items-center gap-2 text-slate-200 cursor-pointer">
                <input v-model="perm.canAutoCommentBlog" type="checkbox" class="accent-emerald-400" />
                <span>Auto-Comment Blog</span>
              </label>
            </div>

            <div class="flex items-center justify-between pt-2">
              <span class="text-[10px] text-rose-400 font-bold">Core DB Write: LOCKED (FALSE)</span>
              <button
                type="button"
                @click="saveRolePermissions(perm)"
                :disabled="savingRole === perm.roleKey"
                class="px-3.5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-extrabold cursor-pointer disabled:opacity-50"
              >
                {{ savingRole === perm.roleKey ? 'Salvataggio...' : 'Salva Permessi DB' }}
              </button>
            </div>
          </div>
        </div>
      </section>

      <!-- 2. SANDBOX SEMANTICO & SCANSIONE TARGET (FORUM / BLOG) -->
      <section class="bg-dkp-card/95 border border-dkp-border rounded-2xl p-6 card-glow space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="text-lg font-extrabold text-white font-display m-0">
              2. Parser Semantico Live &amp; Auto-Commento On-Demand
            </h2>
            <p class="text-xs text-slate-400 font-sans m-0 mt-1">
              Testa il motore su uno snippet Markdown oppure avvia l'analisi + auto-commento su un Thread Forum o Articolo Blog esistente.
            </p>
          </div>

          <div class="flex items-center gap-2">
            <button
              type="button"
              @click="scanMode = 'snippet'"
              :class="scanMode === 'snippet' ? 'bg-cyan-400 text-slate-950 font-extrabold' : 'bg-[#030712] text-slate-300 border border-slate-800'"
              class="px-3 py-1.5 rounded-xl text-xs cursor-pointer"
            >
              Snippet Sandbox
            </button>
            <button
              type="button"
              @click="scanMode = 'forum'"
              :class="scanMode === 'forum' ? 'bg-violet-500 text-white font-extrabold' : 'bg-[#030712] text-slate-300 border border-slate-800'"
              class="px-3 py-1.5 rounded-xl text-xs cursor-pointer"
            >
              Thread Forum ID
            </button>
            <button
              type="button"
              @click="scanMode = 'blog'"
              :class="scanMode === 'blog' ? 'bg-amber-400 text-slate-950 font-extrabold' : 'bg-[#030712] text-slate-300 border border-slate-800'"
              class="px-3 py-1.5 rounded-xl text-xs cursor-pointer"
            >
              Articolo Blog Slug
            </button>
          </div>
        </div>

        <div v-if="scanMode === 'snippet'" class="space-y-3">
          <input
            v-model="sandboxTitle"
            type="text"
            placeholder="Titolo contesto tecnico..."
            class="w-full px-3.5 py-2.5 rounded-xl border text-xs"
          />
          <textarea
            v-model="sandboxContent"
            rows="6"
            placeholder="Incolla markdown con code block ```ts ... ```"
            class="w-full px-3.5 py-2.5 rounded-xl border text-xs font-mono"
          ></textarea>
        </div>

        <div v-else-if="scanMode === 'forum'" class="flex flex-col sm:flex-row gap-3">
          <input
            v-model="targetThreadId"
            type="number"
            placeholder="ID Thread Forum (es. 12)"
            class="flex-1 px-3.5 py-2.5 rounded-xl border text-xs"
          />
          <label class="inline-flex items-center gap-2 text-xs text-emerald-300 font-bold">
            <input v-model="publishAutoComment" type="checkbox" class="accent-emerald-400" />
            <span>Pubblica auto-commento nel thread se rileva problemi</span>
          </label>
        </div>

        <div v-else class="flex flex-col sm:flex-row gap-3">
          <input
            v-model="targetBlogSlug"
            type="text"
            placeholder="Slug articolo blog (es. architettura-pure-sql-neon)"
            class="flex-1 px-3.5 py-2.5 rounded-xl border text-xs"
          />
          <label class="inline-flex items-center gap-2 text-xs text-emerald-300 font-bold">
            <input v-model="publishAutoComment" type="checkbox" class="accent-emerald-400" />
            <span>Pubblica auto-commento nell'articolo se rileva problemi</span>
          </label>
        </div>

        <button
          type="button"
          @click="runLiveScan"
          :disabled="isScanning"
          class="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold cursor-pointer disabled:opacity-50"
        >
          {{ isScanning ? 'Analisi Semantica in corso...' : 'Esegui Scansione DocKeeper + ArchGuard' }}
        </button>

        <!-- Risultato Live -->
        <div v-if="liveResult" class="bg-[#050914] border border-cyan-500/35 rounded-2xl p-4 space-y-3 text-xs">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-cyan-300 font-extrabold">
              Code Blocks Rilevati: {{ liveResult.codeBlocksCount }} &bull; Fingerprint: {{ liveResult.fingerprint }}
            </span>
            <span v-if="liveResult.autoCommented" class="px-2.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold">
              Auto-Commento Pubblicato!
            </span>
          </div>

          <div
            v-for="(f, idx) in [...(liveResult.docKeeperFindings || []), ...(liveResult.archGuardFindings || [])]"
            :key="idx"
            class="bg-[#030712] border border-slate-800 rounded-xl p-3 space-y-1"
          >
            <div class="flex items-center gap-2">
              <span
                :class="f.agent === 'sentinel_dockeeper' ? 'text-amber-300' : 'text-violet-300'"
                class="font-extrabold uppercase text-[10px]"
              >
                [{{ f.agent }}]
              </span>
              <span class="text-white font-bold">{{ f.title }}</span>
            </div>
            <p class="text-slate-300 font-sans m-0">{{ f.recommendation }}</p>
            <div class="text-emerald-400 text-[11px]">Fix: <code>{{ f.modernReplacement }}</code></div>
          </div>
        </div>
      </section>

      <!-- 3. TELEMETRIA LIVE SENTINEL NETWORK & FIREWALL STREAM -->
      <section class="bg-dkp-card/95 border border-dkp-border rounded-2xl p-6 card-glow space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="text-lg font-extrabold text-white font-display m-0">
              3. Telemetria Live Sentinel Network &amp; Stream Ruflo
            </h2>
            <p class="text-xs text-slate-400 font-sans m-0 mt-1">
              Agenti attivi su NeonDB (<code>users.is_bot = TRUE</code>), stream decisionale <code>sentinel_logs</code> ed eventuali quarantene firewall.
            </p>
          </div>
          <span class="px-2.5 py-1 rounded-lg bg-[#050914] border border-slate-800 text-cyan-300 text-[11px] font-bold">
            Bot Attivi: {{ bots.length }} &bull; Log Recenti: {{ sentinelLogs.length }}
          </span>
        </div>

        <div v-if="shadowbannedUsers.length > 0" class="bg-rose-500/10 border border-rose-500/40 rounded-xl p-4 space-y-2">
          <div class="text-xs font-extrabold text-rose-300 uppercase">Utenti in Quarantena Firewall ({{ shadowbannedUsers.length }})</div>
          <div
            v-for="u in shadowbannedUsers"
            :key="u.id"
            class="flex flex-wrap items-center justify-between gap-2 bg-[#050914] border border-rose-500/30 rounded-lg px-3 py-2 text-xs"
          >
            <div>
              <strong class="text-white">@{{ u.username }}</strong>
              <span class="text-slate-400 ml-2">{{ u.banReason || 'Firewall Trigger' }}</span>
            </div>
            <button
              type="button"
              @click="revokeShadowban(u.id)"
              class="px-2.5 py-1 rounded bg-emerald-500 text-slate-950 font-extrabold text-[11px] cursor-pointer"
            >
              Revoca Shadowban
            </button>
          </div>
        </div>

        <div v-if="sentinelLogs.length === 0" class="text-xs text-slate-400 py-3">
          Nessun evento registrato in <code>sentinel_logs</code>. Lancia uno Swarm Ruflo o uno Sweep per popolare lo stream.
        </div>

        <div v-else class="space-y-2 max-h-96 overflow-y-auto pr-1">
          <div
            v-for="log in sentinelLogs"
            :key="log.id"
            class="bg-[#050914] border border-slate-800 rounded-xl p-3.5 text-xs space-y-1"
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2 flex-wrap">
                <span class="px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 font-extrabold text-[10px]">
                  {{ log.sentinel }}
                </span>
                <span class="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-bold text-[10px]">
                  {{ log.actionType }}
                </span>
                <span class="text-slate-300 font-bold">{{ log.summary }}</span>
              </div>
              <span class="text-[10px] text-slate-400">
                {{ new Date(log.createdAt).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' }) }}
              </span>
            </div>
            <p v-if="log.reasoningTrace" class="text-[11px] text-slate-400 font-sans m-0">
              {{ log.reasoningTrace }}
            </p>
          </div>
        </div>
      </section>

      <!-- 4. STORICO SCANSIONI KNOWLEDGE DEPENDABOT -->
      <section class="bg-dkp-card/95 border border-dkp-border rounded-2xl p-6 card-glow space-y-3">
        <h2 class="text-lg font-extrabold text-white font-display m-0">
          4. Registro Audit Knowledge Dependabot (Ultimi 40 Rilevamenti)
        </h2>

        <div v-if="scans.length === 0" class="text-xs text-slate-400 py-4">
          Nessuna scansione registrata finora. Pubblica un thread/articolo con code block o esegui un Audit Retroattivo.
        </div>

        <div v-else class="space-y-2.5">
          <div
            v-for="s in scans"
            :key="s.id"
            class="bg-[#050914] border border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
          >
            <div class="space-y-1">
              <div class="flex items-center gap-2 flex-wrap">
                <span class="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-cyan-300 text-[10px] font-bold uppercase">
                  {{ s.entityType }}
                </span>
                <span class="font-bold text-white font-sans text-sm">{{ s.entityTitle }}</span>
                <span v-if="s.autoCommented" class="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px] font-extrabold">
                  AUTO-COMMENTED
                </span>
              </div>
              <div class="text-[11px] text-slate-400">
                Code Blocks: <strong class="text-white">{{ s.codeBlocksCount }}</strong> &bull;
                DocKeeper: <strong class="text-amber-300">{{ s.docKeeperCount }}</strong> &bull;
                ArchGuard: <strong class="text-violet-300">{{ s.archGuardCount }}</strong>
              </div>
            </div>

            <div class="text-[11px] text-slate-400 shrink-0">
              {{ new Date(s.createdAt).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' }) }}
            </div>
          </div>
        </div>
      </section>
    </div>
  </DkpAdminShell>
</template>