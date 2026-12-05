<!-- app/pages/tools/nexus-api-explorer.vue -->
<script setup lang="ts">
import { getDkpClientAuthHeaders } from '~/utils/dkpClientAuthHeaders'
import { ref, computed, onMounted } from 'vue'
import DkpAdsWidget from '~/components/ads/DkpAdsWidget.vue' 

useDkpSeo({
  title: 'DKP Nexus API Explorer — Intelligent API Client & Sentinel Guard',
  description: 'Client API intelligente potenziato da Sentinel Network©, auto-documentazione OpenAPI 3.1 (BEMYAGENT.md), Auto-Healing e monitoraggio real-time.'
})

type ThemeMode = 'cyberpunk' | 'sepia'
const themeMode = ref<ThemeMode>('cyberpunk')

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
  DKP_API_KEY: 'dkp_live_demo_key_replace_me'
})
const newEnvKey = ref('')
const newEnvVal = ref('')
const isEncryptedSynced = ref(false)

// Execution & Intelligence State
const isSending = ref(false)
const executionResult = ref<any>(null)
const historyList = ref<any[]>([])
const toastMsg = ref('')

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
    const res: any = await $fetch('/api/nexus/workspaces').catch(() => null)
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
  const __notifyExplorerXp = () => {
    if (typeof window !== 'undefined') window.dispatchEvent(new Event('dkp:xp_updated'))
  }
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

    // __dkpExplorerClientAuthMerged
    const clientAuth = typeof getDkpClientAuthHeaders === 'function' ? getDkpClientAuthHeaders() : {}
    const mergedOutboundHeaders = { ...clientAuth, ...parsedHeaders }
    const res: any = await $fetch('/api/nexus/execute', {
      headers: clientAuth,
            method: 'POST',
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
  __notifyExplorerXp()
  } catch (err: any) {
    notify(`❌ Errore esecuzione: ${err?.statusMessage || 'Errore di rete'}`)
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
  if (!text) return
  navigator.clipboard.writeText(text)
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
  if (m === 'GET') return 'text-emerald-400'
  if (m === 'POST') return 'text-cyan-400'
  if (m === 'PUT' || m === 'PATCH') return 'text-amber-400'
  return 'text-rose-400'
}

onMounted(() => {
  if (import.meta.client) {
    envVars.value.BASE_URL = window.location.origin
  }
  loadWorkspaceAndHistory()
})

const autoHealNotice = ref('')
async function applyAutoHealingPatch() {
  await hydrateUserDkpApiKey(true)
    if (hydratedDkpApiKey.value && typeof requestHeaders !== 'undefined' && Array.isArray(requestHeaders.value)) {
      requestHeaders.value.push({ key: 'Authorization', value: `Bearer ${hydratedDkpApiKey.value}`, enabled: true })
    }
    autoHealNotice.value = ''
  try {
    // 1. Pulisce eventuali header Authorization / x-api-key invalidi o con placeholder {{...}}
    if (typeof requestHeaders !== 'undefined' && Array.isArray(requestHeaders.value)) {
      requestHeaders.value = requestHeaders.value.filter((h: any) => {
        const k = String(h?.key || '').toLowerCase()
        const v = String(h?.value || '')
        if ((k === 'authorization' || k === 'x-api-key') && (!v || v.includes('{{') || v.includes('revoked') || v.includes('test'))) {
          return false
        }
        return true
      })
    }
    if (typeof apiKeyInput !== 'undefined' && String(apiKeyInput.value || '').includes('{{')) {
      apiKeyInput.value = ''
    }
    // 2. Normalizza metodo POST e JSON body se l'endpoint e' /api/news/vote o /api/news/apply
    if (typeof requestUrl !== 'undefined' && (String(requestUrl.value).includes('/api/news/vote') || String(requestUrl.value).includes('/api/news/apply'))) {
      if (typeof requestMethod !== 'undefined') requestMethod.value = 'POST'
      if (typeof requestBody !== 'undefined' && (!requestBody.value || !String(requestBody.value).trim())) {
        requestBody.value = JSON.stringify({ itemId: 1 }, null, 2)
      }
    }
    autoHealNotice.value = 'Patch Auto-Healing applicata: header ripuliti e sessione cookie attiva. Rilancio richiesta...'
    // 3. Rilancia automaticamente la richiesta se la funzione di invio e' disponibile
    const sendCandidates = [
      typeof sendRequest === 'function' ? sendRequest : null,
      typeof executeRequest === 'function' ? executeRequest : null,
      typeof runRequest === 'function' ? runRequest : null
    ].filter(Boolean)
    if (sendCandidates[0]) {
      await sendCandidates[0]()
    }
  } catch (e) {
    console.error('[Auto-Healing Patch Error]:', e)
  }
}


const hydratedDkpApiKey = ref('')
const hydratingExplorerKey = ref(false)

function injectDkpKeyIntoExplorerState(key: string) {
  if (!key) return
  hydratedDkpApiKey.value = key

  // 1. Popola eventuale ref dedicato al campo DKP Key
  if (typeof apiKeyInput !== 'undefined') apiKeyInput.value = key
  if (typeof dkpKey !== 'undefined') dkpKey.value = key
  if (typeof apiKey !== 'undefined') apiKey.value = key

  // 2. Aggiorna la variabile d'ambiente {{DKP_API_KEY}} nella collection Env
  const envCandidates = [
    typeof envVars !== 'undefined' ? envVars : null,
    typeof environment !== 'undefined' ? environment : null,
    typeof variables !== 'undefined' ? variables : null
  ].filter(Boolean)

  for (const envRef of envCandidates) {
    const val = (envRef as any).value
    if (Array.isArray(val)) {
      const existing = val.find((item: any) => String(item?.key || item?.name || '').toUpperCase() === 'DKP_API_KEY')
      if (existing) {
        existing.value = key
      } else {
        val.push({ key: 'DKP_API_KEY', value: key, secret: true })
      }
    } else if (val && typeof val === 'object') {
      val.DKP_API_KEY = key
    }
  }
}

async function hydrateUserDkpApiKey(forceRefresh = false) {
  if (!import.meta.client || hydratingExplorerKey.value) return
  hydratingExplorerKey.value = true
  try {
    const storageKey = 'dkp_explorer_live_key'
    if (!forceRefresh) {
      const cached = sessionStorage.getItem(storageKey)
      if (cached && cached.startsWith('dkp_live_')) {
        injectDkpKeyIntoExplorerState(cached)
        return
      }
    }
    const res: any = await $fetch('/api/user/explorer-key', {
      headers: { ...getDkpClientAuthHeaders(), ...(typeof builtHeaders !== 'undefined' ? builtHeaders : {}) }, headers: getDkpClientAuthHeaders() }).catch(() => null)
    if (res?.authenticated && res?.apiKey) {
      sessionStorage.setItem(storageKey, res.apiKey)
      injectDkpKeyIntoExplorerState(res.apiKey)
    }
  } finally {
    hydratingExplorerKey.value = false
  }
}

onMounted(() => {
  hydrateUserDkpApiKey(false)
})


if (import.meta.client && !(window as any).__nexusExplorerXpSyncBound) {
  ;(window as any).__nexusExplorerXpSyncBound = true
  const origFetch = window.fetch.bind(window)
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const urlStr = typeof input === 'string' ? input : (input instanceof URL ? input.toString() : input.url)
    const isLocalApi = urlStr.includes('/api/')
    const nextInit: RequestInit = { ...(init || {}) }
    if (isLocalApi) {
      nextInit.credentials = 'include'
      const autoHeaders = typeof getDkpClientAuthHeaders === 'function' ? getDkpClientAuthHeaders() : {}
      const mergedHeaders = new Headers(nextInit.headers || {})
      for (const [k, v] of Object.entries(autoHeaders)) {
        if (!mergedHeaders.has(k) && v) mergedHeaders.set(k, v)
      }
      nextInit.headers = mergedHeaders
    }
    const resp = await origFetch(input, nextInit)
    if (isLocalApi && resp.ok) {
      try {
        const cloned = resp.clone()
        const json = await cloned.json().catch(() => null)
        if (json?.persisted && typeof json?.currentXp === 'number') {
          window.dispatchEvent(new CustomEvent('dkp:xp-updated', { detail: { xp: json.currentXp } }))
        }
      } catch {}
    }
    return resp
  }
}


if (import.meta.client && !(window as any).__forceLocalBaseUrl) {
  ;(window as any).__forceLocalBaseUrl = true
  try {
    const isLocal = ['localhost', '127.0.0.1'].includes(window.location.hostname)
    if (isLocal) {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i)
        if (!k) continue
        const raw = localStorage.getItem(k)
        if (raw && raw.includes('https://devkernelpulse.org')) {
          localStorage.setItem(k, raw.replace(/https:\/\/devkernelpulse\.org/g, window.location.origin))
        }
      }
    }
  } catch {}
}

</script>

<template>
  <div
    class="min-h-screen transition-colors duration-300 px-3 sm:px-6 py-6 font-display"
    :class="themeMode === 'cyberpunk' ? 'bg-[#030712] text-slate-100' : 'bg-[#f6f1e7] text-stone-900'"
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
      <!-- TOP BAR: BRANDING + SENTINEL SHIELD + THEME SWITCHER -->
      <header
        class="rounded-2xl border p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
        :class="themeMode === 'cyberpunk' ? 'bg-[#070d1d] border-cyan-500/30 shadow-[0_0_25px_rgba(34,211,238,0.08)]' : 'bg-[#ede5d5] border-stone-300'"
      >
        <div class="flex items-center gap-3.5 flex-wrap">
          <span class="px-2.5 py-1 rounded-lg bg-cyan-500/15 border border-cyan-400/60 text-cyan-400 font-mono text-xs font-extrabold">
            DKP KERNEL v2.6.5-PURE-SQL
          </span>
          <h1 class="text-xl sm:text-2xl font-extrabold m-0 tracking-tight">
            ⚡ DKP Nexus API Explorer
          </h1>
          <span class="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 font-mono text-[11px] font-bold">
            🛡️ SENTINEL GUARD ACTIVE
          </span>
          <span class="px-2.5 py-0.5 rounded-full bg-violet-500/15 border border-violet-500/40 text-violet-300 font-mono text-[11px] font-bold">
            🤖 BEMYAGENT.md OpenAPI 3.1
          </span>
        </div>

        <div class="flex items-center gap-2.5 flex-wrap font-mono text-xs">
          <label class="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-700/60 cursor-pointer select-none">
            <input v-model="blockOnHighRisk" type="checkbox" class="accent-cyan-400" />
            <span class="font-bold">Blocca SQLi/XSS/SSRF</span>
          </label>

          <button
            type="button"
            class="px-3 py-2 rounded-xl border font-bold cursor-pointer transition-all"
            :class="themeMode === 'cyberpunk' ? 'bg-slate-900 border-slate-700 text-amber-300 hover:border-amber-400' : 'bg-stone-800 border-stone-700 text-cyan-300'"
           @click="applyAutoHealingPatch()">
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

      <!-- MAIN 3-COLUMN WORKSPACE (INSOMNIA ENGINE LAYOUT) -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[720px]">
        <!-- COLONNA 1: SIDEBAR (COLLECTIONS, ENVIRONMENTS, HISTORY) -->
        <aside 
		 class="lg:col-span-3 min-w-0 rounded-2xl border p-4 flex flex-col gap-4 font-mono"
          :class="themeMode === 'cyberpunk' ? 'bg-[#070d1d] border-slate-800' : 'bg-[#ede5d5] border-stone-300'"
        >
          <div class="grid grid-cols-3 gap-1 p-1 rounded-xl bg-black/25 text-[11px]">
            <button
              type="button"
              @click="sidebarTab = 'collection'"
              class="py-2 rounded-lg font-bold cursor-pointer border-none"
              :class="sidebarTab === 'collection' ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400 bg-transparent'"
            >
              📁 Collection
            </button>
            <button
              type="button"
              @click="sidebarTab = 'env'"
              class="py-2 rounded-lg font-bold cursor-pointer border-none"
              :class="sidebarTab === 'env' ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400 bg-transparent'"
            >
              🔐 Env ({{ Object.keys(envVars).length }})
            </button>
            <button
              type="button"
              @click="sidebarTab = 'history'"
              class="py-2 rounded-lg font-bold cursor-pointer border-none"
              :class="sidebarTab === 'history' ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400 bg-transparent'"
            >
              🕒 History
            </button>
          </div>

          <!-- TAB COLLECTION -->
          <div v-if="sidebarTab === 'collection'" class="flex flex-col gap-2.5 flex-1">
            <div class="flex items-center justify-between">
              <span class="text-[11px] uppercase tracking-wider text-slate-400 font-bold">DKP API Collection</span>
              <button
                type="button"
                @click="addNewRequest"
                class="px-2.5 py-1 rounded-lg bg-cyan-500/15 border border-cyan-400/50 text-cyan-300 text-[11px] font-bold cursor-pointer"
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
                    ? 'bg-cyan-500/15 border-cyan-400/60'
                    : themeMode === 'cyberpunk'
                      ? 'bg-[#030712] border-slate-800 hover:border-slate-700'
                      : 'bg-[#f6f1e7] border-stone-300'
                "
              >
                <div class="flex items-center gap-2">
                  <span class="text-[10px] font-extrabold" :class="methodColor(item.method)">{{ item.method }}</span>
                  <span class="text-xs font-bold truncate">{{ item.name }}</span>
                </div>
                <span class="text-[10px] text-slate-400 truncate">{{ item.url }}</span>
              </button>
            </div>
          </div>

          <!-- TAB ENVIRONMENTS (AES-GCM ENCRYPTED) -->
          <div v-if="sidebarTab === 'env'" class="flex flex-col gap-3 flex-1">
            <div class="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-[11px] text-emerald-300">
              🔒 Le variabili sono cifrate lato client con <strong>WebCrypto AES-GCM</strong> prima della sincronizzazione cloud.
            </div>

            <div class="flex flex-col gap-2">
              <div
                v-for="(val, key) in envVars"
                :key="key"
                class="p-2.5 rounded-xl bg-black/25 border border-slate-800 flex flex-col gap-1"
              >
                <span class="text-[10px] text-cyan-400 font-bold" v-text="`{{${key}}}`"></span>
                <input
                  v-model="envVars[key]"
                  type="text"
                  class="w-full bg-transparent border border-slate-700 rounded-lg px-2 py-1 text-xs outline-none focus:border-cyan-400"
                />
              </div>
            </div>

            <div class="border-t border-slate-800 pt-3 flex flex-col gap-2">
              <input
                v-model="newEnvKey"
                type="text"
                placeholder="Nome variabile (es. DKP_API_KEY)"
                class="w-full bg-black/25 border border-slate-800 rounded-xl px-3 py-2 text-xs outline-none"
              />
              <input
                v-model="newEnvVal"
                type="text"
                placeholder="Valore (es. dkp_live_...)"
                class="w-full bg-black/25 border border-slate-800 rounded-xl px-3 py-2 text-xs outline-none"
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
            <div v-if="historyList.length === 0" class="text-xs text-slate-400 text-center py-8">
              Nessuna chiamata registrata nel ledger.
            </div>
            <div
              v-for="h in historyList"
              :key="h.id"
              class="p-2.5 rounded-xl bg-black/25 border border-slate-800 flex flex-col gap-1 text-[11px]"
            >
              <div class="flex items-center justify-between">
                <span class="font-extrabold" :class="methodColor(h.method)">{{ h.method }}</span>
                <span
                  class="px-1.5 py-0.5 rounded text-[10px] font-bold"
                  :class="h.sentinelBlocked ? 'bg-rose-500/20 text-rose-300' : Number(h.status) < 300 ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'"
                >
                  {{ h.sentinelBlocked ? 'BLOCKED' : `HTTP ${h.status}` }} &bull; {{ h.latencyMs }}ms
                </span>
              </div>
              <span class="text-slate-400 truncate">{{ h.url }}</span>
            </div>
          </div>
        </aside>

        <!-- COLONNA 2: REQUEST BUILDER -->
        <section
          class="lg:col-span-4 min-w-0 rounded-2xl border p-4 flex flex-col gap-4 font-mono"
          :class="themeMode === 'cyberpunk' ? 'bg-[#070d1d] border-slate-800' : 'bg-[#ede5d5] border-stone-300'"
        >
         <div class="flex items-center justify-between gap-2 min-w-0">
         <input
           v-model="reqName"
           type="text"
           class="min-w-0 flex-1 bg-transparent border-b border-slate-700 pb-1 text-sm font-bold outline-none focus:border-cyan-400 truncate"
         />
         <button
           type="button"
           @click="saveCurrentToCollection"
           class="shrink-0 px-2.5 py-1 rounded-lg bg-slate-800 text-cyan-300 text-[11px] font-bold cursor-pointer border border-slate-700 hover:border-cyan-400"
         >
           💾 Salva
         </button>
       </div>

       <!-- URL & SEND BAR (Zero Overflow) -->
       <div class="flex flex-col gap-2">
         <div class="flex items-center gap-2 min-w-0">
           <select
             v-model="reqMethod"
             class="shrink-0 px-2.5 py-2.5 rounded-xl bg-[#030712] border border-slate-700 text-cyan-300 font-extrabold text-xs outline-none cursor-pointer"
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
             class="min-w-0 flex-1 px-3 py-2.5 rounded-xl bg-[#030712] border border-slate-700 text-white text-xs outline-none focus:border-cyan-400"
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

          <!-- REQUEST SUB-TABS -->
          <div class="flex gap-1.5 border-b border-slate-800 pb-2 text-xs">
            <button
              type="button"
              @click="reqSubTab = 'body'"
              class="px-3 py-1.5 rounded-lg font-bold cursor-pointer border-none"
              :class="reqSubTab === 'body' ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400 bg-transparent'"
            >
              JSON Body
            </button>
            <button
              type="button"
              @click="reqSubTab = 'headers'"
              class="px-3 py-1.5 rounded-lg font-bold cursor-pointer border-none"
              :class="reqSubTab === 'headers' ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400 bg-transparent'"
            >
              Headers
            </button>
            <button
              type="button"
              @click="reqSubTab = 'auth'"
              class="px-3 py-1.5 rounded-lg font-bold cursor-pointer border-none"
              :class="reqSubTab === 'auth' ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400 bg-transparent'"
            >
              🔑 DKP Key
            </button>
          </div>

          <textarea
            v-if="reqSubTab === 'body'"
            v-model="reqBodyText"
            rows="18"
            placeholder='{ "key": "value" }'
            class="w-full flex-1 bg-[#030712] border border-slate-800 rounded-xl p-3.5 text-xs text-emerald-300 outline-none focus:border-cyan-400 resize-none"
          ></textarea>

          <textarea
            v-if="reqSubTab === 'headers'"
            v-model="reqHeadersText"
            rows="18"
            placeholder='{ "Authorization": "Bearer {{DKP_API_KEY}}" }'
            class="w-full flex-1 bg-[#030712] border border-slate-800 rounded-xl p-3.5 text-xs text-cyan-300 outline-none focus:border-cyan-400 resize-none"
          ></textarea>

          <div v-if="reqSubTab === 'auth'" class="flex flex-col gap-3 p-3 rounded-xl bg-black/25 border border-slate-800 text-xs">
            <p class="text-slate-300 m-0">
              Incolla la tua chiave <code>dkp_live_...</code> acquistata nello Shop DKP o generata nella API Console:
            </p>
            <input
              v-model="envVars.DKP_API_KEY"
              type="text"
              placeholder="dkp_live_..."
              class="w-full bg-[#030712] border border-slate-700 rounded-xl px-3 py-2 text-cyan-300 outline-none"
            />
            <NuxtLink to="/shop" class="text-cyan-400 underline text-[11px]">
              🛒 Acquista una nuova chiave dkp_live_... nello Shop DKP &rarr;
            </NuxtLink>
          </div>
        </section>

        <!-- COLONNA 3: RESPONSE + SENTINEL + SMART OPENAPI + AUTO-HEALING + MONITOR -->
        <section
          class="lg:col-span-4 min-w-0 rounded-2xl border p-4 flex flex-col gap-4 font-mono"
          :class="themeMode === 'cyberpunk' ? 'bg-[#070d1d] border-slate-800' : 'bg-[#ede5d5] border-stone-300'"
        >
          <!-- STATUS BAR -->
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div v-if="executionResult?.response" class="flex items-center gap-2 flex-wrap">
              <span
                class="px-2.5 py-1 rounded-lg text-xs font-extrabold"
                :class="
                  executionResult.blockedBySentinel
                    ? 'bg-rose-500/20 text-rose-300 border border-rose-500/50'
                    : executionResult.response.status < 300
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/50'
                      : 'bg-amber-500/20 text-amber-300 border border-amber-500/50'
                "
              >
                {{ executionResult.response.status }} {{ executionResult.response.statusText }}
              </span>
              <span class="px-2.5 py-1 rounded-lg bg-slate-900 text-cyan-300 text-xs font-bold">
                ⚡ {{ executionResult.response.latencyMs }} ms
              </span>
              <span
                class="px-2.5 py-1 rounded-lg text-xs font-bold"
                :class="executionResult.sentinel?.riskScore >= 80 ? 'bg-emerald-500/15 text-emerald-300' : 'bg-rose-500/20 text-rose-300'"
              >
                🛡️ Sentinel Score: {{ executionResult.sentinel?.riskScore }}/100
              </span>
            </div>
            <span v-else class="text-xs text-slate-400">Premi 🚀 Send per analizzare e documentare l'API</span>
          </div>

          <!-- INTELLIGENCE TABS -->
          <div class="flex flex-wrap gap-1.5 text-[11px]">
            <button
              type="button"
              @click="resSubTab = 'response'"
              class="px-2.5 py-1.5 rounded-lg font-bold cursor-pointer border-none"
              :class="resSubTab === 'response' ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400 bg-transparent'"
            >
              📄 Response
            </button>
            <button
              type="button"
              @click="resSubTab = 'sentinel'"
              class="px-2.5 py-1.5 rounded-lg font-bold cursor-pointer border-none"
              :class="resSubTab === 'sentinel' ? 'bg-rose-500/20 text-rose-300' : 'text-slate-400 bg-transparent'"
            >
              🛡️ Sentinel ({{ executionResult?.sentinel?.findings?.length || 0 }})
            </button>
            <button
              type="button"
              @click="resSubTab = 'openapi'"
              class="px-2.5 py-1.5 rounded-lg font-bold cursor-pointer border-none"
              :class="resSubTab === 'openapi' ? 'bg-violet-500/20 text-violet-300' : 'text-slate-400 bg-transparent'"
            >
              📘 OpenAPI 3.1
            </button>
            <button
              type="button"
              @click="resSubTab = 'healing'"
              class="px-2.5 py-1.5 rounded-lg font-bold cursor-pointer border-none"
              :class="resSubTab === 'healing' ? 'bg-amber-500/20 text-amber-300' : 'text-slate-400 bg-transparent'"
            >
              🩺 Auto-Healing
            </button>
            <button
              type="button"
              @click="resSubTab = 'monitor'"
              class="px-2.5 py-1.5 rounded-lg font-bold cursor-pointer border-none"
              :class="resSubTab === 'monitor' ? 'bg-emerald-500/20 text-emerald-300' : 'text-slate-400 bg-transparent'"
            >
              📈 Monitor
            </button>
          </div>

          <!-- 1. RESPONSE BODY -->
          <pre
            v-if="resSubTab === 'response'"
            class="flex-1 bg-[#030712] border border-slate-800 rounded-xl p-3.5 text-xs text-slate-200 overflow-auto max-h-[540px] m-0 whitespace-pre-wrap"
          >{{ executionResult?.response?.body || '// Nessuna risposta ancora ricevuta.' }}</pre>

          <!-- 2. SENTINEL SECURITY REPORT -->
          <div v-if="resSubTab === 'sentinel'" class="flex-1 flex flex-col gap-3 overflow-auto max-h-[540px]">
            <div
              v-if="!executionResult?.sentinel?.findings?.length"
              class="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs"
            >
              ✅ Nessuna vulnerabilità SQLi, XSS, SSRF o leak di credenziali rilevata dal Sentinel Network©.
            </div>
            <div
              v-for="(f, idx) in executionResult?.sentinel?.findings || []"
              :key="idx"
              class="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/40 flex flex-col gap-1.5 text-xs"
            >
              <div class="flex items-center justify-between">
                <span class="font-extrabold text-rose-300">[{{ f.severity }}] {{ f.code }}</span>
              </div>
              <p class="text-white m-0">{{ f.message }}</p>
              <p class="text-cyan-300 text-[11px] m-0">💡 Fix: {{ f.recommendation }}</p>
            </div>
          </div>

          <!-- 3. SMART OPENAPI 3.1 (BEMYAGENT.md) -->
          <div v-if="resSubTab === 'openapi'" class="flex-1 flex flex-col gap-2 overflow-auto max-h-[540px]">
            <div class="flex items-center justify-between">
              <span class="text-[11px] text-violet-300 font-bold">Schema OpenAPI 3.1 inferito via BEMYAGENT.md</span>
              <button
                v-if="executionResult?.openApiSpec"
                type="button"
                @click="copyText(JSON.stringify(executionResult.openApiSpec, null, 2))"
                class="px-2.5 py-1 rounded-lg bg-violet-500/20 text-violet-200 text-[11px] font-bold cursor-pointer border border-violet-500/40"
              >
                📋 Copia OpenAPI JSON
              </button>
            </div>
            <pre class="flex-1 bg-[#030712] border border-slate-800 rounded-xl p-3.5 text-xs text-violet-200 overflow-auto m-0">{{
              executionResult?.openApiSpec
                ? JSON.stringify(executionResult.openApiSpec, null, 2)
                : '// Esegui una chiamata per generare la specifica OpenAPI 3.1 automatica.'
            }}</pre>
          </div>

          <!-- 4. AUTO-HEALING DIFF -->
          <div v-if="resSubTab === 'healing'" class="flex-1 flex flex-col gap-3 overflow-auto max-h-[540px]">
            <div v-if="!executionResult?.autoHealing" class="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs">
              🟢 Endpoint sano: nessun intervento di Auto-Healing necessario.
            </div>
            <div v-else class="p-4 rounded-xl bg-amber-500/10 border border-amber-500/40 flex flex-col gap-3 text-xs">
              <strong class="text-amber-300">{{ executionResult.autoHealing.detectedIssue }}</strong>
              <ul class="m-0 pl-4 text-slate-200 space-y-1">
                <li v-for="(s, i) in executionResult.autoHealing.suggestions" :key="i">{{ s }}</li>
              </ul>
              <button
                type="button"
                @click="applyAutoHealing"
                class="self-start px-4 py-2 rounded-xl bg-amber-400 text-slate-950 font-extrabold text-xs cursor-pointer border-none"
              >
                ✨ Applica Patch Automatica
              </button>
<p v-if="autoHealNotice" class="text-emerald-300 font-mono text-[11px] mt-2 mb-0">✓ {{ autoHealNotice }}</p>
            </div>
          </div>

          <!-- 5. REAL-TIME MONITOR DASHBOARD -->
          <div v-if="resSubTab === 'monitor'" class="flex-1 flex flex-col gap-3">
            <div class="grid grid-cols-2 gap-2.5">
              <div class="p-3 rounded-xl bg-black/30 border border-slate-800">
                <div class="text-[10px] text-slate-400">LATENZA MEDIA</div>
                <div class="text-lg font-extrabold text-cyan-400">{{ telemetryStats.avgLatency }} ms</div>
              </div>
              <div class="p-3 rounded-xl bg-black/30 border border-slate-800">
                <div class="text-[10px] text-slate-400">SUCCESS RATE</div>
                <div class="text-lg font-extrabold text-emerald-400">{{ telemetryStats.successRate }}%</div>
              </div>
              <div class="p-3 rounded-xl bg-black/30 border border-slate-800">
                <div class="text-[10px] text-slate-400">MINACCE BLOCCATE</div>
                <div class="text-lg font-extrabold text-rose-400">{{ telemetryStats.blockedCount }}</div>
              </div>
              <div class="p-3 rounded-xl bg-black/30 border border-slate-800">
                <div class="text-[10px] text-slate-400">RICHIESTE TRACCIATE</div>
                <div class="text-lg font-extrabold text-violet-400">{{ telemetryStats.total }}</div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  </div>
  <!-- SOLO WIDGET SPAZIO -->
      <DkpAdsWidget
        placement="feedInline"
        layout="horizontal"
        :limit="3"
        :show-advertise-link="true"
      />
</template>