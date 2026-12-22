// app/composables/useDkpPuter.ts
// DKP Sentinel - Client-side Puter.js accelerator (SSR-safe, opt-in User-Pays)
import { ref } from 'vue'

export interface PuterDraftPayload {
  updatedAt: number
  content: string
  meta?: Record<string, unknown>
}

const DKP_KV_PREFIX = 'dkp_v28_'
const MAX_OCR_BYTES = 10 * 1024 * 1024
const MAX_DRAFT_BYTES = 250_000
const FORBIDDEN_KEY_PATTERN = /(vault|canary|secret|token|apikey|api_key|password|bemyagent)/i
const SENSITIVE_CONTENT_PATTERN = /(?:\bdkp_(?:live|canary)_[a-z0-9_-]{8,}\b|\bsk-(?:proj-|ant-|or-)?[a-z0-9_-]{20,}\b|\bgh[pousr]_[a-z0-9_]{20,}\b|\bgithub_pat_[a-z0-9_]{20,}\b|\bakia[0-9a-z]{16}\b|\baiza[0-9a-z_-]{30,}\b|\bxox[baprs]-[a-z0-9-]{10,}\b|\beyj[a-z0-9_-]{10,}\.eyj[a-z0-9_-]{10,}\.[a-z0-9_-]{10,}\b|-----begin [a-z0-9 ]{1,32}private key-----|\bbearer\s+[a-z0-9._-]{20,})/i

let cachedPuter: any = null
let loadPromise: Promise<any> | null = null
let activeAudio: HTMLAudioElement | null = null

function normalizeSlotKey(slotKey: string): string {
  const clean = String(slotKey || '').trim().replace(/[^a-zA-Z0-9_.-]/g, '_').slice(0, 64)
  if (!clean) throw new Error('Chiave bozza non valida.')
  if (FORBIDDEN_KEY_PATTERN.test(clean)) {
    throw new Error('Chiave riservata non consentita su Puter KV.')
  }
  return `${DKP_KV_PREFIX}${clean}`
}

export const useDkpPuter = () => {
  const isLoaded = ref(Boolean(cachedPuter))
  const isProcessing = ref(false)
  const isSpeaking = ref(false)
  const lastError = ref<string | null>(null)

  // Lazy-loading rigoroso solo lato browser (SSR-safe per Cloud Run)
  const loadPuter = async (): Promise<any> => {
    if (!import.meta.client) return null
    if (cachedPuter) {
      isLoaded.value = true
      return cachedPuter
    }
    if (loadPromise) return loadPromise

    loadPromise = import('@heyputer/puter.js')
      .then((mod: any) => {
        const sdk = mod?.puter ?? mod?.default ?? null
        if (!sdk) {
          throw new Error('Export Puter non trovato in @heyputer/puter.js.')
        }
        cachedPuter = sdk
        isLoaded.value = true
        return sdk
      })
      .catch((err: any) => {
        lastError.value = err?.message || 'Impossibile inizializzare Puter SDK'
        loadPromise = null
        isLoaded.value = Boolean(cachedPuter)
        return null
      })

    return loadPromise
  }

  const extractPuterError = (err: any, fallback: string): string => {
    const raw =
      (typeof err === 'string' ? err : '') ||
      err?.message ||
      err?.error?.message ||
      err?.error ||
      ''
    const msg = String(raw || '').trim()
    if (/401|unauthoriz|not\s*signed|login|non\s*autorizz/i.test(msg)) {
      return 'Sessione Puter non autorizzata (401). Completa il popup di login Puter su questo dominio (localhost e produzione hanno sessioni separate).'
    }
    if (/402|429|quota|credit|insufficient|rate\s*limit|usage/i.test(msg)) {
      return 'Quota o crediti Puter insufficienti (modello User-Pays). Verifica il tuo account Puter e riprova più tardi.'
    }
    if (/cancel|abort|denied|permission|forbidden|403/i.test(msg)) {
      return 'Autorizzazione Puter negata o annullata. Concedi il permesso nel popup Puter per continuare.'
    }
    if (/network|failed to fetch|offline|timeout|econn|unavailable|503|502/i.test(msg)) {
      return 'Servizio Puter momentaneamente non raggiungibile. Controlla la connessione e riprova.'
    }
    return msg || fallback
  }

  const ensurePuterAuth = async (puter: any): Promise<boolean> => {
    if (!puter?.auth) return true
    try {
      const signedIn = typeof puter.auth.isSignedIn === 'function'
        ? await puter.auth.isSignedIn()
        : true
      if (signedIn) return true
      if (typeof puter.auth.signIn === 'function') {
        await puter.auth.signIn()
        return typeof puter.auth.isSignedIn === 'function'
          ? Boolean(await puter.auth.isSignedIn())
          : true
      }
      return true
    } catch (err: any) {
      lastError.value = extractPuterError(
        err,
        'Accesso Puter annullato o non autorizzato. Completa il popup di login Puter per usare Salva/Carica KV.'
      )
      return false
    }
  }

  // 1. OCR Screenshot -> testo pulito per Sentinel Scan / GraphRAG
  const extractCodeFromScreenshot = async (imageFile: File): Promise<string | null> => {
    lastError.value = null
    if (!import.meta.client) return null
    if (!imageFile || !imageFile.type.startsWith('image/')) {
      lastError.value = 'Seleziona un file immagine valido (PNG, JPG, WebP).'
      return null
    }
    if (imageFile.size > MAX_OCR_BYTES) {
      lastError.value = 'Immagine troppo grande (max 10 MB).'
      return null
    }

    isProcessing.value = true
    try {
      const puter = await loadPuter()
      if (!puter) return null
      const extracted = await puter.ai.img2txt(imageFile)
      const text = typeof extracted === 'string'
        ? extracted
        : (typeof extracted?.text === 'string' ? extracted.text : '')
      const trimmed = text.trim()
      if (!trimmed) {
        lastError.value = 'Nessun testo leggibile trovato nello screenshot.'
        return null
      }
      return trimmed
    } catch (err: any) {
      lastError.value = extractPuterError(err, 'Errore durante analisi OCR')
      return null
    } finally {
      isProcessing.value = false
    }
  }

  // 2. KV Store opt-in lato client (zero I/O su NeonDB, mai dati sensibili/Vault/Canary)
  const saveClientDraft = async (slotKey: string, payload: PuterDraftPayload): Promise<boolean> => {
    lastError.value = null
    if (!import.meta.client) return false

    let fullKey = ''
    let serialized = ''
    try {
      fullKey = normalizeSlotKey(slotKey)
      serialized = JSON.stringify(payload)
      const byteLength = typeof TextEncoder !== 'undefined'
        ? new TextEncoder().encode(serialized).byteLength
        : serialized.length
      if (byteLength > MAX_DRAFT_BYTES) {
        throw new Error('Bozza troppo grande per il salvataggio rapido KV (max 250 KB UTF-8).')
      }
      if (SENSITIVE_CONTENT_PATTERN.test(serialized)) {
        throw new Error('Rilevata possibile chiave, token o segreto nella bozza: rimuovilo prima di salvare su Puter KV.')
      }
    } catch (err: any) {
      lastError.value = err?.message || 'Payload bozza non valido'
      return false
    }

    isProcessing.value = true
    try {
      const puter = await loadPuter()
      if (!puter) return false
      if (!(await ensurePuterAuth(puter))) return false
      await puter.kv.set(fullKey, serialized)
      return true
    } catch (err: any) {
      lastError.value = extractPuterError(err, 'Errore salvataggio KV')
      return false
    } finally {
      isProcessing.value = false
    }
  }

  const getClientDraft = async (slotKey: string): Promise<PuterDraftPayload | null> => {
    lastError.value = null
    if (!import.meta.client) return null

    let fullKey = ''
    try {
      fullKey = normalizeSlotKey(slotKey)
    } catch (err: any) {
      lastError.value = err?.message || 'Chiave bozza non valida'
      return null
    }

    isProcessing.value = true
    try {
      const puter = await loadPuter()
      if (!puter) return null
      if (!(await ensurePuterAuth(puter))) return null
      const raw = await puter.kv.get(fullKey)
      if (!raw) return null
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw
      if (!parsed || typeof parsed !== 'object' || typeof parsed.content !== 'string' || (parsed.updatedAt !== undefined && (typeof parsed.updatedAt !== 'number' || !Number.isFinite(parsed.updatedAt)))) return null
      return parsed as PuterDraftPayload
    } catch (err: any) {
      lastError.value = extractPuterError(err, 'Errore lettura KV')
      return null
    } finally {
      isProcessing.value = false
    }
  }

  const deleteClientDraft = async (slotKey: string): Promise<boolean> => {
    lastError.value = null
    if (!import.meta.client) return false
    try {
      const fullKey = normalizeSlotKey(slotKey)
      const puter = await loadPuter()
      if (!puter) return false
      if (!(await ensurePuterAuth(puter))) return false
      await puter.kv.del(fullKey)
      return true
    } catch (err: any) {
      lastError.value = extractPuterError(err, 'Errore rimozione KV')
      return false
    }
  }

  // 3. Sintesi vocale client-side per Audit Report e Blog
  const stopAudio = (): void => {
    if (activeAudio) {
      try {
        activeAudio.pause()
        activeAudio.currentTime = 0
      } catch {
        // ignore audio stop errors
      }
      activeAudio = null
    }
    isSpeaking.value = false
  }

  const readAloud = async (text: string): Promise<HTMLAudioElement | null> => {
    lastError.value = null
    if (!import.meta.client) return null
    stopAudio()

    const cleanText = String(text || '').replace(/[#*`]/g, '').trim().slice(0, 1200)
    if (!cleanText) return null

    isProcessing.value = true
    try {
      const puter = await loadPuter()
      if (!puter) return null
      const audio: HTMLAudioElement = await puter.ai.txt2speech(cleanText)
      activeAudio = audio
      audio.addEventListener('ended', () => {
        if (activeAudio === audio) {
          activeAudio = null
          isSpeaking.value = false
        }
      }, { once: true })
      audio.addEventListener('error', () => {
        if (activeAudio === audio) {
          activeAudio = null
          isSpeaking.value = false
        }
      }, { once: true })
      await audio.play()
      isSpeaking.value = true
      return audio
    } catch (err: any) {
      lastError.value = err?.message || 'Errore sintesi vocale'
      isSpeaking.value = false
      return null
    } finally {
      isProcessing.value = false
    }
  }

  return {
    isLoaded,
    isProcessing,
    isSpeaking,
    lastError,
    loadPuter,
    extractCodeFromScreenshot,
    saveClientDraft,
    getClientDraft,
    deleteClientDraft,
    readAloud,
    stopAudio
  }
}
