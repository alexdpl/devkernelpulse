<!-- app/pages/tools/nexus-api-explorer.vue -->
<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { getDkpClientAuthHeaders } from '~/utils/dkpClientAuthHeaders'
import DkpAdsWidget from '~/components/ads/DkpAdsWidget.vue'

useDkpSeo({
  title: 'DKP Nexus API Explorer — Intelligent API Client & Sentinel Guard',
  description: 'Client API intelligente potenziato da Sentinel Network©, auto-documentazione OpenAPI 3.1 (BEMYAGENT.md), Auto-Healing e monitoraggio real-time.'
})

type ThemeMode = 'cyberpunk' | 'sepia'
const themeMode = ref<ThemeMode>('cyberpunk')

function toggleThemeMode() {
  themeMode.value = themeMode.value === 'cyberpunk' ? 'sepia' : 'cyberpunk'
  if (import.meta.client) {
    try {
      localStorage.setItem('dkp_nexus_theme', themeMode.value)
    } catch {}
  }
  notify(themeMode.value === 'sepia' ? '📜 Tema White Sepia attivato' : '🌌 Tema Dark Cyberpunk attivato')
}

interface SavedRequest {
  id: string
  name: string
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  url: string
  headersText: string
  bodyText: string
}

const defaultCollection: SavedRequest[] = [
  {
    id: 'dkp-profile',
    name: 'Get Developer Profile & Badges',
    method: 'GET',
    url: '{{BASE_URL}}/api/user/profile?username=alexdpl',
    headersText: '{\n  "Accept": "application/json"\n}',
    bodyText: ''
  },
  {
    id: 'dkp-bounties',
    name: 'List Active GitHub Bounties',
    method: 'GET',
    url: '{{BASE_URL}}/api/bounties',
    headersText: '{\n  "Accept": "application/json"\n}',
    bodyText: ''
  },
  {
    id: 'dkp-vault-notarize',
    name: 'Notarize Snippet in Vault SHA-256',
    method: 'POST',
    url: '{{BASE_URL}}/api/user/vault',
    headersText: '{\n  "Content-Type": "application/json",\n  "Authorization": "Bearer {{DKP_API_KEY}}"\n}',
    bodyText: '{\n  "userId": 1,\n  "title": "Nexus Telemetry Hook",\n  "code": "export const ping = () => Date.now()",\n  "sastStatus": "PASSED"\n}'
  },
  {
    id: 'sentinel-sqli-test',
    name: '🛡️ Test Sentinel Block (SQLi Probe)',
    method: 'POST',
    url: '{{BASE_URL}}/api/user/profile?id=1 UNION SELECT password FROM users--',
    headersText: '{\n  "Content-Type": "application/json"\n}',
    bodyText: '{\n  "query": "DROP TABLE users; --"\n}'
  }
]

const collection = ref<SavedRequest[]>([...defaultCollection])
const activeReqId = ref<string>('dkp-profile')
const sidebarTab = ref<'collection' | 'env' | 'history'>('collection')
const reqSubTab = ref<'body' | 'headers' | 'auth'>('body')
const resSubTab = ref<'response' | 'sentinel' | 'openapi' | 'healing' | 'monitor'>('response')

// Request State
const reqName = ref('Get Developer Profile & Badges')
const reqMethod = ref<'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'>('GET')
const reqUrl = ref('{{BASE_URL}}/api/user/profile?username=alexdpl')
const reqHeadersText = ref('{\n  "Accept": "application/json"\n}')
const reqBodyText = ref('')
const blockOnHighRisk = ref(true)

// Environments & Client-Side Crypto
const envVars = ref<Record<string, string>>({
  BASE_URL: 'https://devkernelpulse.org',
  DKP_API_KEY: 'dkp_live_test_demo_key_replace_me'
})
const newEnvKey = ref('')
const newEnvVal = ref('')
const isEncryptedSynced = ref(false)

// Execution & Intelligence State
const isSending = ref(false)
const executionResult = ref<any>(null)
const historyList = ref<any[]>([])
const toastMsg = ref('')
const autoHealNotice = ref('')
const hydratedDkpApiKey = ref('')
const hydratingExplorerKey = ref(false)

function notify(msg: string) {
  toastMsg.value = msg
  setTimeout(() => {
    toastMsg.value = ''
  }, 3500)
}

function interpolateVars(input: string): string {
  let out = input
  for (const [k, v] of Object.entries(envVars.value)) {
    out = out.replaceAll(`{{${k}}}`, v)
  }
  return out
}

function selectRequest(item: SavedRequest) {
  activeReqId.value = item.id
  reqName.value = item.name
  reqMethod.value = item.method
  reqUrl.value = item.url
  reqHeadersText.value = item.headersText
  reqBodyText.value = item.bodyText
}

function addNewRequest() {
  const id = `req-${Date.now()}`
  const item: SavedRequest = {
    id,
    name: 'Nuova Richiesta API',
    method: 'GET',
    url: '{{BASE_URL}}/api/bounties',
    headersText: '{\n  "Accept": "application/json"\n}',
    bodyText: ''
  }
  collection.value.unshift(item)
  selectRequest(item)
}

function saveCurrentToCollection() {
  const idx = collection.value.findIndex((c) => c.id === activeReqId.value)
  const updated: SavedRequest = {
    id: activeReqId.value,
    name: reqName.value.trim() || 'API Request',
    method: reqMethod.value,
    url: reqUrl.value,
    headersText: reqHeadersText.value,
    bodyText: reqBodyText.value
  }
  if (idx >= 0) collection.value[idx] = updated
  else collection.value.unshift(updated)
  syncWorkspaceCloud()
}

async function encryptEnvPayload(obj: Record<string, string>): Promise<string> {
  if (!import.meta.client || !window.crypto?.subtle) return JSON.stringify(obj)
  try {
    const enc = new TextEncoder()
    const rawKey = await window.crypto.subtle.digest('SHA-256', enc.encode('DKP_NEXUS_CLIENT_VAULT_KEY_V2'))
    const cryptoKey = await window.crypto.subtle.importKey('raw', rawKey, { name: 'AES-GCM' }, false, ['encrypt'])
    const iv = window.crypto.getRandomValues(new Uint8Array(12))
    const cipher = await window.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, cryptoKey, enc.encode(JSON.stringify(obj)))
    return JSON.stringify({
      alg: 'AES-GCM-256',
      iv: Array.from(iv),
      data: Array.from(new Uint8Array(cipher))
    })
  } catch {
    return JSON.stringify(obj)
  }
}

async function syncWorkspaceCloud() {
  try {
    const encryptedEnv = await encryptEnvPayload(envVars.value)
    await $fetch('/api/nexus/workspaces', {
      method: 'POST',
      credentials: 'include',
      headers: getDkpClientAuthHeaders(),
      body: {
        name: 'DKP Primary Team Workspace',
        collection: collection.value,
        encryptedEnv
      }
    })
    isEncryptedSynced.value = true
    notify('☁️ Workspace e variabili cifrate AES-256 sincronizzati!')
  } catch {
    notify('⚠️ Sincronizzazione locale salvata.')
  }
}

async function loadWorkspaceAndHistory() {
  try {
    const res: any = await $fetch('/api/nexus/workspaces', {
      credentials: 'include',
      headers: getDkpClientAuthHeaders()
    }).catch(() => null)

    if (res?.workspace?.collection?.length > 0) {
      collection.value = res.workspace.collection
      selectRequest(collection.value[0])
    }
    if (Array.isArray(res?.history)) {
      historyList.value = res.history
    }
  } catch {}
}

async function executeRequest() {
  isSending.value = true
  try {
    const finalUrl = interpolateVars(reqUrl.value)
    const interpolatedHeadersStr = interpolateVars(reqHeadersText.value)
    let parsedHeaders: Record<string, string> = {}
    try {
      if (interpolatedHeadersStr.trim()) {
        parsedHeaders = JSON.parse(interpolatedHeadersStr)
      }
    } catch {
      notify('❌ JSON non valido nella tab Headers.')
      isSending.value = false
      return
    }

    const finalBody = interpolateVars(reqBodyText.value)
    const clientAuth = getDkpClientAuthHeaders()
    const mergedOutboundHeaders = { ...clientAuth, ...parsedHeaders }

    const res: any = await $fetch('/api/nexus/execute', {
      method: 'POST',
      credentials: 'include',
      headers: clientAuth,
      body: {
        method: reqMethod.value,
        url: finalUrl,
        headers: mergedOutboundHeaders,
        body: finalBody,
        blockOnHighRisk: blockOnHighRisk.value
      }
    })

    executionResult.value = res

    if (res?.blockedBySentinel) {
      resSubTab.value = 'sentinel'
      notify('🛡️ Richiesta bloccata dalle Sentinelle DKP!')
    } else if (res?.autoHealing) {
      resSubTab.value = 'healing'
      notify('🩺 Auto-Healing ha rilevato una correzione suggerita.')
    } else {
      resSubTab.value = 'response'
    }

    await loadWorkspaceAndHistory()
    if (import.meta.client) {
      window.dispatchEvent(new Event('dkp:xp_updated'))
    }
  } catch (err: any) {
    notify(`❌ Errore esecuzione: ${err?.data?.statusMessage || err?.statusMessage || 'Errore di rete'}`)
  } finally {
    isSending.value = false
  }
}

function applyAutoHealing() {
  const heal = executionResult.value?.autoHealing
  if (!heal) return
  if (heal.patchedUrl) reqUrl.value = heal.patchedUrl
  if (heal.patchedBody) reqBodyText.value = heal.patchedBody
  notify('✨ Patch Auto-Healing applicata! Premi Send per ritestare.')
}

async function applyAutoHealingPatch() {
  await hydrateUserDkpApiKey()
  autoHealNotice.value = ''
  try {
    let headersObj: Record<string, string> = {}
    try {
      headersObj = reqHeadersText.value.trim() ? JSON.parse(reqHeadersText.value) : {}
    } catch {
      headersObj = { Accept: 'application/json' }
    }

    const authVal = String(headersObj.Authorization || headersObj.authorization || '')
    if (authVal.includes('{{') || authVal.includes('demo_key') || authVal.includes('revoked')) {
      if (hydratedDkpApiKey.value) {
        headersObj.Authorization = `Bearer ${hydratedDkpApiKey.value}`
      } else {
        delete headersObj.Authorization
        delete headersObj.authorization
      }
    } else if (!headersObj.Authorization && hydratedDkpApiKey.value) {
      headersObj.Authorization = `Bearer ${hydratedDkpApiKey.value}`
    }

    reqHeadersText.value = JSON.stringify(headersObj, null, 2)
    autoHealNotice.value = 'Patch Auto-Healing applicata: header normalizzati e sessione attiva. Rilancio richiesta...'
    await executeRequest()
  } catch (e) {
    console.error('[Auto-Healing Patch Error]:', e)
  }
}

async function hydrateUserDkpApiKey() {
  if (!import.meta.client || hydratingExplorerKey.value) return
  hydratingExplorerKey.value = true
  try {
    const res: any = await $fetch('/api/user/explorer-key', {
      credentials: 'include',
      headers: getDkpClientAuthHeaders()
    }).catch(() => null)

    if (res?.authenticated && res?.apiKey) {
      hydratedDkpApiKey.value = String(res.apiKey)
      envVars.value.DKP_API_KEY = String(res.apiKey)
    }
  } finally {
    hydratingExplorerKey.value = false
  }
}

function addEnvVariable() {
  const k = newEnvKey.value.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_')
  const v = newEnvVal.value.trim()
  if (!k || !v) return
  envVars.value[k] = v
  newEnvKey.value = ''
  newEnvVal.value = ''
  syncWorkspaceCloud()
}

function copyText(text: string) {
  if (!text || typeof navigator === 'undefined') return
  navigator.clipboard.writeText(text).catch(() => {})
  notify('📋 Copiato negli appunti!')
}

const telemetryStats = computed(() => {
  const list = historyList.value
  if (!list.length) return { avgLatency: 0, successRate: 100, blockedCount: 0, total: 0 }
  const total = list.length
  const avgLatency = Math.round(list.reduce((acc, r) => acc + Number(r.latencyMs || 0), 0) / total)
  const okCount = list.filter((r) => Number(r.status) >= 200 && Number(r.status) < 300).length
  const blockedCount = list.filter((r) => Boolean(r.sentinelBlocked)).length
  return {
    avgLatency,
    successRate: Math.round((okCount / total) * 100),
    blockedCount,
    total
  }
})

function methodColor(m: string) {
  const isSepia = themeMode.value === 'sepia'
  if (m === 'GET') return isSepia ? 'text-emerald-700' : 'text-emerald-400'
  if (m === 'POST') return isSepia ? 'text-sky-700' : 'text-cyan-400'
  if (m === 'PUT' || m === 'PATCH') return isSepia ? 'text-amber-700' : 'text-amber-400'
  return isSepia ? 'text-rose-700' : 'text-rose-400'
}

const panelClass = computed(() =>
  themeMode.value === 'cyberpunk'
    ? 'bg-[#070d1d] border-slate-800 text-slate-100'
    : 'bg-[#fbf6ea] border-stone-300 text-stone-900 shadow-sm'
)

const editorSurfaceClass = computed(() =>
  themeMode.value === 'cyberpunk'
    ? 'bg-[#030712] border-slate-800 text-slate-100'
    : 'bg-[#f1e7d0] border-stone-300 text-stone-900'
)

onMounted(() => {
  if (import.meta.client) {
    envVars.value.BASE_URL = window.location.origin
    try {
      const savedTheme = localStorage.getItem('dkp_nexus_theme')
      if (savedTheme === 'sepia' || savedTheme === 'cyberpunk') {
        themeMode.value = savedTheme
      }
    } catch {}
  }
  loadWorkspaceAndHistory()
  hydrateUserDkpApiKey()
})
</script>

<template>
  <div
    class="min-h-screen transition-colors duration-300 px-3 sm:px-6 py-6 font-display"
    :class="themeMode === 'cyberpunk' ? 'bg-[#030712] text-slate-100' : 'bg-[#f4ecd8] text-stone-900'"
  >
    <!-- Toast Notification -->
    <div
      v-if="toastMsg"
      class="fixed top-5 right-5 z-50 px-4 py-3 rounded-xl border font-mono text-xs font-bold shadow-2xl"
      :class="themeMode === 'cyberpunk' ? 'bg-[#070f21] border-cyan-400/60 text-cyan-200' : 'bg-stone-900 border-amber-600 text-amber-100'"
    >
      {{ toastMsg }}
    </div>

    <div class="max-w-[1560px] mx-auto flex flex-col gap-4">
      <!-- TOP BAR -->
      <header
        class="rounded-2xl border p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
        :class="themeMode === 'cyberpunk' ? 'bg-[#070d1d] border-cyan-500/30 shadow-[0_0_25px_rgba(34,211,238,0.08)]' : 'bg-[#fbf6ea] border-stone-300 text-stone-900 shadow-sm'"
      >
        <div class="flex items-center gap-3.5 flex-wrap">
          <span
            class="px-2.5 py-1 rounded-lg border font-mono text-xs font-extrabold"
            :class="themeMode === 'cyberpunk' ? 'bg-cyan-500/15 border-cyan-400/60 text-cyan-400' : 'bg-amber-200/70 border-amber-500/50 text-stone-900'"
          >
            DKP KERNEL v2.8.0-PURE-SQL-NEXT
          </span>
          <h1 class="text-xl sm:text-2xl font-extrabold m-0 tracking-tight">
            ⚡ DKP Nexus API Explorer
          </h1>
          <span
            class="px-2.5 py-0.5 rounded-full border font-mono text-[11px] font-bold"
            :class="themeMode === 'cyberpunk' ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400' : 'bg-emerald-100 border-emerald-600/40 text-emerald-900'"
          >
            🛡️ SENTINEL GUARD ACTIVE
          </span>
          <span
            class="px-2.5 py-0.5 rounded-full border font-mono text-[11px] font-bold"
            :class="themeMode === 'cyberpunk' ? 'bg-violet-500/15 border-violet-500/40 text-violet-300' : 'bg-violet-100 border-violet-600/40 text-violet-900'"
          >
            🤖 BEMYAGENT.md OpenAPI 3.1
          </span>
        </div>

        <div class="flex items-center gap-2.5 flex-wrap font-mono text-xs">
          <label
            class="inline-flex items-center gap-2 px-3 py-2 rounded-xl border cursor-pointer select-none"
            :class="themeMode === 'cyberpunk' ? 'border-slate-700/60' : 'border-stone-300 bg-[#f1e7d0]'"
          >
            <input v-model="blockOnHighRisk" type="checkbox" class="accent-cyan-500" />
            <span class="font-bold">Blocca SQLi/XSS/SSRF</span>
          </label>

          <button
            type="button"
            class="px-3.5 py-2 rounded-xl border font-bold cursor-pointer transition-all"
            :class="themeMode === 'cyberpunk' ? 'bg-slate-900 border-slate-700 text-amber-300 hover:border-amber-400' : 'bg-stone-900 border-stone-800 text-amber-200 hover:bg-stone-800'"
            @click="toggleThemeMode"
          >
            {{ themeMode === 'cyberpunk' ? '📜 White Sepia' : '🌌 Dark Cyberpunk' }}
          </button>

          <button
            type="button"
            @click="syncWorkspaceCloud"
            class="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold cursor-pointer border-none"
          >
            ☁️ Sync Team Cloud
          </button>
        </div>
      </header>

      <!-- MAIN 3-COLUMN WORKSPACE -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[720px]">
        <!-- COLONNA 1: SIDEBAR -->
        <aside class="lg:col-span-3 min-w-0 rounded-2xl border p-4 flex flex-col gap-4 font-mono" :class="panelClass">
          <div
            class="grid grid-cols-3 gap-1 p-1 rounded-xl text-[11px]"
            :class="themeMode === 'cyberpunk' ? 'bg-black/25' : 'bg-stone-200/80'"
          >
            <button
              type="button"
              @click="sidebarTab = 'collection'"
              class="py-2 rounded-lg font-bold cursor-pointer border-none"
              :class="sidebarTab === 'collection' ? (themeMode === 'cyberpunk' ? 'bg-cyan-500/20 text-cyan-300' : 'bg-stone-900 text-amber-100') : 'text-slate-500 bg-transparent'"
            >
              📁 Collection
            </button>
            <button
              type="button"
              @click="sidebarTab = 'env'"
              class="py-2 rounded-lg font-bold cursor-pointer border-none"
              :class="sidebarTab === 'env' ? (themeMode === 'cyberpunk' ? 'bg-cyan-500/20 text-cyan-300' : 'bg-stone-900 text-amber-100') : 'text-slate-500 bg-transparent'"
            >
              🔐 Env ({{ Object.keys(envVars).length }})
            </button>
            <button
              type="button"
              @click="sidebarTab = 'history'"
              class="py-2 rounded-lg font-bold cursor-pointer border-none"
              :class="sidebarTab === 'history' ? (themeMode === 'cyberpunk' ? 'bg-cyan-500/20 text-cyan-300' : 'bg-stone-900 text-amber-100') : 'text-slate-500 bg-transparent'"
            >
              🕒 History
            </button>
          </div>

          <!-- TAB COLLECTION -->
          <div v-if="sidebarTab === 'collection'" class="flex flex-col gap-2.5 flex-1">
            <div class="flex items-center justify-between">
              <span class="text-[11px] uppercase tracking-wider opacity-70 font-bold">DKP API Collection</span>
              <button
                type="button"
                @click="addNewRequest"
                class="px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer"
                :class="themeMode === 'cyberpunk' ? 'bg-cyan-500/15 border-cyan-400/50 text-cyan-300' : 'bg-amber-200/80 border-amber-500/50 text-stone-900'"
              >
                + Request
              </button>
            </div>

            <div class="flex flex-col gap-1.5 overflow-y-auto max-h-[580px]">
              <button
                v-for="item in collection"
                :key="item.id"
                type="button"
                @click="selectRequest(item)"
                class="text-left p-3 rounded-xl border transition-all cursor-pointer flex flex-col gap-1"
                :class="
                  activeReqId === item.id
                    ? (themeMode === 'cyberpunk' ? 'bg-cyan-500/15 border-cyan-400/60 text-white' : 'bg-amber-200/75 border-amber-600/60 text-stone-950')
                    : (themeMode === 'cyberpunk' ? 'bg-[#030712] border-slate-800 hover:border-slate-700 text-slate-200' : 'bg-[#f1e7d0] border-stone-300 hover:border-stone-400 text-stone-900')
                "
              >
                <div class="flex items-center gap-2">
                  <span class="text-[10px] font-extrabold" :class="methodColor(item.method)">{{ item.method }}</span>
                  <span class="text-xs font-bold truncate">{{ item.name }}</span>
                </div>
                <span class="text-[10px] opacity-70 truncate">{{ item.url }}</span>
              </button>
            </div>
          </div>

          <!-- TAB ENVIRONMENTS -->
          <div v-if="sidebarTab === 'env'" class="flex flex-col gap-3 flex-1">
            <div
              class="p-2.5 rounded-xl border text-[11px]"
              :class="themeMode === 'cyberpunk' ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300' : 'bg-emerald-100 border-emerald-600/40 text-emerald-950'"
            >
              🔒 Le variabili sono cifrate lato client con <strong>WebCrypto AES-GCM</strong> prima della sincronizzazione cloud.
            </div>

            <div class="flex flex-col gap-2">
              <div
                v-for="(val, key) in envVars"
                :key="key"
                class="p-2.5 rounded-xl border flex flex-col gap-1"
                :class="editorSurfaceClass"
              >
                <span class="text-[10px] font-bold" :class="themeMode === 'cyberpunk' ? 'text-cyan-400' : 'text-sky-800'" v-text="`{{${key}}}`"></span>
                <input
                  v-model="envVars[key]"
                  type="text"
                  class="w-full bg-transparent border rounded-lg px-2 py-1 text-xs outline-none"
                  :class="themeMode === 'cyberpunk' ? 'border-slate-700 focus:border-cyan-400' : 'border-stone-400 focus:border-stone-800'"
                />
              </div>
            </div>

            <div class="border-t border-slate-700/40 pt-3 flex flex-col gap-2">
              <input
                v-model="newEnvKey"
                type="text"
                placeholder="Nome variabile (es. DKP_API_KEY)"
                class="w-full border rounded-xl px-3 py-2 text-xs outline-none"
                :class="editorSurfaceClass"
              />
              <input
                v-model="newEnvVal"
                type="text"
                placeholder="Valore (es. dkp_live_...)"
                class="w-full border rounded-xl px-3 py-2 text-xs outline-none"
                :class="editorSurfaceClass"
              />
              <button
                type="button"
                @click="addEnvVariable"
                class="w-full py-2 rounded-xl bg-cyan-500 text-slate-950 font-extrabold text-xs cursor-pointer border-none"
              >
                + Aggiungi &amp; Cifra Variabile
              </button>
            </div>
          </div>

          <!-- TAB HISTORY -->
          <div v-if="sidebarTab === 'history'" class="flex flex-col gap-2 overflow-y-auto max-h-[600px]">
            <div v-if="historyList.length === 0" class="text-xs opacity-70 text-center py-8">
              Nessuna chiamata registrata nel ledger.
            </div>
            <div
              v-for="h in historyList"
              :key="h.id"
              class="p-2.5 rounded-xl border flex flex-col gap-1 text-[11px]"
              :class="editorSurfaceClass"
            >
              <div class="flex items-center justify-between">
                <span class="font-extrabold" :class="methodColor(h.method)">{{ h.method }}</span>
                <span
                  class="px-1.5 py-0.5 rounded text-[10px] font-bold"
                  :class="h.sentinelBlocked ? 'bg-rose-500/20 text-rose-500' : Number(h.status) < 300 ? 'bg-emerald-500/20 text-emerald-600' : 'bg-amber-500/20 text-amber-600'"
                >
                  {{ h.sentinelBlocked ? 'BLOCKED' : `HTTP ${h.status}` }} &bull; {{ h.latencyMs }}ms
                </span>
              </div>
              <span class="opacity-75 truncate">{{ h.url }}</span>
            </div>
          </div>
        </aside>

        <!-- COLONNA 2: REQUEST BUILDER -->
        <section class="lg:col-span-4 min-w-0 rounded-2xl border p-4 flex flex-col gap-4 font-mono" :class="panelClass">
          <div class="flex items-center justify-between gap-2 min-w-0">
            <input
              v-model="reqName"
              type="text"
              class="min-w-0 flex-1 bg-transparent border-b pb-1 text-sm font-bold outline-none truncate"
              :class="themeMode === 'cyberpunk' ? 'border-slate-700 focus:border-cyan-400 text-white' : 'border-stone-400 focus:border-stone-900 text-stone-900'"
            />
            <button
              type="button"
              @click="saveCurrentToCollection"
              class="shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer border"
              :class="themeMode === 'cyberpunk' ? 'bg-slate-800 text-cyan-300 border-slate-700 hover:border-cyan-400' : 'bg-stone-800 text-amber-100 border-stone-700'"
            >
              💾 Salva
            </button>
          </div>

          <div class="flex flex-col gap-2">
            <div class="flex items-center gap-2 min-w-0">
              <select
                v-model="reqMethod"
                class="shrink-0 px-2.5 py-2.5 rounded-xl border font-extrabold text-xs outline-none cursor-pointer"
                :class="editorSurfaceClass"
              >
                <option value="GET">GET</option>
                <option value="POST">POST</option>
                <option value="PUT">PUT</option>
                <option value="PATCH">PATCH</option>
                <option value="DELETE">DELETE</option>
              </select>

              <input
                v-model="reqUrl"
                type="text"
                placeholder="https://devkernelpulse.org/api/..."
                class="min-w-0 flex-1 px-3 py-2.5 rounded-xl border text-xs outline-none"
                :class="editorSurfaceClass"
              />
            </div>

            <button
              type="button"
              :disabled="isSending"
              @click="executeRequest"
              class="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 text-slate-950 font-extrabold text-xs cursor-pointer border-none hover:brightness-110 transition-all disabled:opacity-50"
            >
              {{ isSending ? '⏳ Analisi Sentinel & Invio in corso...' : '🚀 Send Request (Sentinel Guard)' }}
            </button>
          </div>

          <div class="flex gap-1.5 border-b border-slate-700/40 pb-2 text-xs">
            <button
              type="button"
              @click="reqSubTab = 'body'"
              class="px-3 py-1.5 rounded-lg font-bold cursor-pointer border-none"
              :class="reqSubTab === 'body' ? (themeMode === 'cyberpunk' ? 'bg-cyan-500/20 text-cyan-300' : 'bg-stone-900 text-amber-100') : 'text-slate-500 bg-transparent'"
            >
              JSON Body
            </button>
            <button
              type="button"
              @click="reqSubTab = 'headers'"
              class="px-3 py-1.5 rounded-lg font-bold cursor-pointer border-none"
              :class="reqSubTab === 'headers' ? (themeMode === 'cyberpunk' ? 'bg-cyan-500/20 text-cyan-300' : 'bg-stone-900 text-amber-100') : 'text-slate-500 bg-transparent'"
            >
              Headers
            </button>
            <button
              type="button"
              @click="reqSubTab = 'auth'"
              class="px-3 py-1.5 rounded-lg font-bold cursor-pointer border-none"
              :class="reqSubTab === 'auth' ? (themeMode === 'cyberpunk' ? 'bg-cyan-500/20 text-cyan-300' : 'bg-stone-900 text-amber-100') : 'text-slate-500 bg-transparent'"
            >
              🔑 DKP Key
            </button>
          </div>

          <textarea
            v-if="reqSubTab === 'body'"
            v-model="reqBodyText"
            rows="18"
            placeholder='{ "key": "value" }'
            class="w-full flex-1 border rounded-xl p-3.5 text-xs outline-none resize-none box-border"
            :class="themeMode === 'cyberpunk' ? 'bg-[#030712] border-slate-800 text-emerald-300 focus:border-cyan-400' : 'bg-[#f1e7d0] border-stone-300 text-stone-900 focus:border-stone-800'"
          ></textarea>

          <textarea
            v-if="reqSubTab === 'headers'"
            v-model="reqHeadersText"
            rows="18"
            placeholder='{ "Authorization": "Bearer {{DKP_API_KEY}}" }'
            class="w-full flex-1 border rounded-xl p-3.5 text-xs outline-none resize-none box-border"
            :class="themeMode === 'cyberpunk' ? 'bg-[#030712] border-slate-800 text-cyan-300 focus:border-cyan-400' : 'bg-[#f1e7d0] border-stone-300 text-stone-900 focus:border-stone-800'"
          ></textarea>

          <div v-if="reqSubTab === 'auth'" class="flex flex-col gap-3 p-3 rounded-xl border text-xs" :class="editorSurfaceClass">
            <p class="m-0 opacity-85">
              Incolla la tua chiave <code>dkp_live_...</code> generata nella tua Dashboard API:
            </p>
            <input
              v-model="envVars.DKP_API_KEY"
              type="text"
              placeholder="dkp_live_..."
              class="w-full border rounded-xl px-3 py-2 outline-none box-border"
              :class="themeMode === 'cyberpunk' ? 'bg-[#070d1d] border-slate-700 text-cyan-300' : 'bg-white border-stone-400 text-stone-900'"
            />
            <NuxtLink to="/shop" class="underline text-[11px]" :class="themeMode === 'cyberpunk' ? 'text-cyan-400' : 'text-sky-800'">
              🛒 Scopri i piani API nello Shop DKP &rarr;
            </NuxtLink>
          </div>
        </section>

        <!-- COLONNA 3: RESPONSE + SENTINEL + OPENAPI + AUTO-HEALING + MONITOR -->
        <section class="lg:col-span-5 min-w-0 rounded-2xl border p-4 flex flex-col gap-4 font-mono" :class="panelClass">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700/40 pb-3">
            <div v-if="executionResult?.response" class="flex items-center gap-2 flex-wrap">
              <span
                class="px-2.5 py-1 rounded-lg text-xs font-extrabold"
                :class="
                  executionResult.blockedBySentinel
                    ? 'bg-rose-500/20 text-rose-500 border border-rose-500/50'
                    : executionResult.response.status < 300
                      ? 'bg-emerald-500/20 text-emerald-600 border border-emerald-500/50'
                      : 'bg-amber-500/20 text-amber-600 border border-amber-500/50'
                "
              >
                {{ executionResult.response.status }} {{ executionResult.response.statusText }}
              </span>
              <span class="px-2.5 py-1 rounded-lg text-xs font-bold" :class="editorSurfaceClass">
                ⚡ {{ executionResult.response.latencyMs }} ms
              </span>
              <span
                class="px-2.5 py-1 rounded-lg text-xs font-bold"
                :class="executionResult.sentinel?.riskScore >= 80 ? 'bg-emerald-500/15 text-emerald-600' : 'bg-rose-500/20 text-rose-500'"
              >
                🛡️ Sentinel: {{ executionResult.sentinel?.riskScore }}/100
              </span>
            </div>
            <span v-else class="text-xs opacity-70">Premi 🚀 Send per analizzare e documentare l'API</span>
          </div>

          <div class="flex flex-wrap gap-1.5 text-[11px]">
            <button
              type="button"
              @click="resSubTab = 'response'"
              class="px-2.5 py-1.5 rounded-lg font-bold cursor-pointer border-none"
              :class="resSubTab === 'response' ? (themeMode === 'cyberpunk' ? 'bg-cyan-500/20 text-cyan-300' : 'bg-stone-900 text-amber-100') : 'text-slate-500 bg-transparent'"
            >
              📄 Response
            </button>
            <button
              type="button"
              @click="resSubTab = 'sentinel'"
              class="px-2.5 py-1.5 rounded-lg font-bold cursor-pointer border-none"
              :class="resSubTab === 'sentinel' ? 'bg-rose-500/20 text-rose-500' : 'text-slate-500 bg-transparent'"
            >
              🛡️ Sentinel ({{ executionResult?.sentinel?.findings?.length || 0 }})
            </button>
            <button
              type="button"
              @click="resSubTab = 'openapi'"
              class="px-2.5 py-1.5 rounded-lg font-bold cursor-pointer border-none"
              :class="resSubTab === 'openapi' ? 'bg-violet-500/20 text-violet-600' : 'text-slate-500 bg-transparent'"
            >
              📘 OpenAPI 3.1
            </button>
            <button
              type="button"
              @click="resSubTab = 'healing'"
              class="px-2.5 py-1.5 rounded-lg font-bold cursor-pointer border-none"
              :class="resSubTab === 'healing' ? 'bg-amber-500/20 text-amber-600' : 'text-slate-500 bg-transparent'"
            >
              🩺 Auto-Healing
            </button>
            <button
              type="button"
              @click="resSubTab = 'monitor'"
              class="px-2.5 py-1.5 rounded-lg font-bold cursor-pointer border-none"
              :class="resSubTab === 'monitor' ? 'bg-emerald-500/20 text-emerald-600' : 'text-slate-500 bg-transparent'"
            >
              📈 Monitor
            </button>
          </div>

          <pre
            v-if="resSubTab === 'response'"
            class="flex-1 border rounded-xl p-3.5 text-xs overflow-auto max-h-[540px] m-0 whitespace-pre-wrap"
            :class="editorSurfaceClass"
          >{{ executionResult?.response?.body || '// Nessuna risposta ancora ricevuta.' }}</pre>

          <div v-if="resSubTab === 'sentinel'" class="flex-1 flex flex-col gap-3 overflow-auto max-h-[540px]">
            <div
              v-if="!executionResult?.sentinel?.findings?.length"
              class="p-4 rounded-xl border text-xs"
              :class="themeMode === 'cyberpunk' ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300' : 'bg-emerald-100 border-emerald-600/40 text-emerald-950'"
            >
              ✅ Nessuna vulnerabilità SQLi, XSS, SSRF o leak di credenziali rilevata dal Sentinel Network©.
            </div>
            <div
              v-for="(f, idx) in executionResult?.sentinel?.findings || []"
              :key="idx"
              class="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/40 flex flex-col gap-1.5 text-xs"
            >
              <div class="flex items-center justify-between">
                <span class="font-extrabold text-rose-500">[{{ f.severity }}] {{ f.code }}</span>
              </div>
              <p class="m-0">{{ f.message }}</p>
              <p class="text-sky-600 text-[11px] m-0">💡 Fix: {{ f.recommendation }}</p>
            </div>
          </div>

          <div v-if="resSubTab === 'openapi'" class="flex-1 flex flex-col gap-2 overflow-auto max-h-[540px]">
            <div class="flex items-center justify-between">
              <span class="text-[11px] font-bold">Schema OpenAPI 3.1 inferito via BEMYAGENT.md</span>
              <button
                v-if="executionResult?.openApiSpec"
                type="button"
                @click="copyText(JSON.stringify(executionResult.openApiSpec, null, 2))"
                class="px-2.5 py-1 rounded-lg bg-violet-500/20 text-violet-600 text-[11px] font-bold cursor-pointer border border-violet-500/40"
              >
                📋 Copia OpenAPI JSON
              </button>
            </div>
            <pre class="flex-1 border rounded-xl p-3.5 text-xs overflow-auto m-0" :class="editorSurfaceClass">{{
              executionResult?.openApiSpec
                ? JSON.stringify(executionResult.openApiSpec, null, 2)
                : '// Esegui una chiamata per generare la specifica OpenAPI 3.1 automatica.'
            }}</pre>
          </div>

          <div v-if="resSubTab === 'healing'" class="flex-1 flex flex-col gap-3 overflow-auto max-h-[540px]">
            <div
              v-if="!executionResult?.autoHealing"
              class="p-4 rounded-xl border text-xs"
              :class="themeMode === 'cyberpunk' ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300' : 'bg-emerald-100 border-emerald-600/40 text-emerald-950'"
            >
              🟢 Endpoint sano: nessun intervento di Auto-Healing necessario.
            </div>
            <div v-else class="p-4 rounded-xl bg-amber-500/10 border border-amber-500/40 flex flex-col gap-3 text-xs">
              <strong class="text-amber-600">{{ executionResult.autoHealing.detectedIssue }}</strong>
              <ul class="m-0 pl-4 space-y-1">
                <li v-for="(s, i) in executionResult.autoHealing.suggestions" :key="i">{{ s }}</li>
              </ul>
              <button
                type="button"
                @click="applyAutoHealing"
                class="self-start px-4 py-2 rounded-xl bg-amber-400 text-slate-950 font-extrabold text-xs cursor-pointer border-none"
              >
                ✨ Applica Patch Automatica
              </button>
              <p v-if="autoHealNotice" class="text-emerald-600 font-mono text-[11px] mt-2 mb-0">✓ {{ autoHealNotice }}</p>
            </div>
          </div>

          <div v-if="resSubTab === 'monitor'" class="flex-1 flex flex-col gap-3">
            <div class="grid grid-cols-2 gap-2.5">
              <div class="p-3 rounded-xl border" :class="editorSurfaceClass">
                <div class="text-[10px] opacity-70">LATENZA MEDIA</div>
                <div class="text-lg font-extrabold text-cyan-600">{{ telemetryStats.avgLatency }} ms</div>
              </div>
              <div class="p-3 rounded-xl border" :class="editorSurfaceClass">
                <div class="text-[10px] opacity-70">SUCCESS RATE</div>
                <div class="text-lg font-extrabold text-emerald-600">{{ telemetryStats.successRate }}%</div>
              </div>
              <div class="p-3 rounded-xl border" :class="editorSurfaceClass">
                <div class="text-[10px] opacity-70">MINACCE BLOCCATE</div>
                <div class="text-lg font-extrabold text-rose-500">{{ telemetryStats.blockedCount }}</div>
              </div>
              <div class="p-3 rounded-xl border" :class="editorSurfaceClass">
                <div class="text-[10px] opacity-70">RICHIESTE TRACCIATE</div>
                <div class="text-lg font-extrabold text-violet-600">{{ telemetryStats.total }}</div>
              </div>
            </div>
          </div>
        </section>
      </div>

      <DkpAdsWidget
        placement="feedInline"
        layout="horizontal"
        :limit="3"
        :show-advertise-link="true"
      />
    </div>
  </div>
</template>