<!-- app/components/DkpTranslateBar.vue -->
<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useDkpTranslator } from '~/composables/useDkpTranslator'

interface TranslatedPayload {
  lang: string
  title: string
  excerpt: string
  content: string
}

interface MdChunk {
  translatable: boolean
  text: string
}

const props = withDefaults(defineProps<{
  title?: string
  excerpt?: string
  content: string
  sourceLang?: string
}>(), {
  title: '',
  excerpt: '',
  sourceLang: 'AUTO'
})

const emit = defineEmits<{
  (e: 'translated', payload: TranslatedPayload): void
  (e: 'reset'): void
}>()

const { currentLang, languages, t } = useDkpTranslator()

const MAX_CHUNK_CHARS = 3200
const targetLang = ref<string>(currentLang.value !== 'IT' ? currentLang.value : 'EN')
const loading = ref(false)
const progressCurrent = ref(0)
const progressTotal = ref(0)
const activeLang = ref<string | null>(null)
const lastProvider = ref('')
const allCached = ref(false)
const partialFallback = ref(false)
const errorMsg = ref('')

const localCache = new Map<string, { payload: TranslatedPayload; provider: string; allCached: boolean; partial: boolean }>()
let activeRequestToken = 0

const targetLangObj = computed(() =>
  languages.find((l) => l.code === targetLang.value) || languages[1] || languages[0]
)

const activeLangObj = computed(() =>
  languages.find((l) => l.code === activeLang.value) || targetLangObj.value
)

const highlightBar = computed(() =>
  currentLang.value !== 'IT' && activeLang.value !== currentLang.value
)

watch(currentLang, (newCode) => {
  if (newCode === 'IT' && activeLang.value) {
    resetToOriginal()
    targetLang.value = 'EN'
    return
  }
  if (newCode !== 'IT' && activeLang.value !== newCode) {
    targetLang.value = newCode
  }
})

watch(() => props.content, () => {
  activeRequestToken += 1
  localCache.clear()
  loading.value = false
  activeLang.value = null
  lastProvider.value = ''
  allCached.value = false
  partialFallback.value = false
  errorMsg.value = ''
  emit('reset')
})

function splitMarkdownPreservingCode(input: string, maxChars = MAX_CHUNK_CHARS): MdChunk[] {
  const raw = String(input || '')
  if (!raw) return []

  const fenceRegex = /(^[ \t]*(?:`{3,}|~{3,})[^\r\n]*\r?\n[\s\S]*?^[ \t]*(?:`{3,}|~{3,})[ \t]*$)/gm
  const segments: MdChunk[] = []
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = fenceRegex.exec(raw)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ translatable: true, text: raw.slice(lastIndex, match.index) })
    }
    segments.push({ translatable: false, text: match[0] })
    lastIndex = match.index + match[0].length
  }
  if (lastIndex < raw.length) {
    segments.push({ translatable: true, text: raw.slice(lastIndex) })
  }

  const out: MdChunk[] = []
  for (const seg of segments) {
    if (!seg.translatable || !seg.text.trim()) {
      out.push({ translatable: false, text: seg.text })
      continue
    }

    const parts = seg.text.split(/(\r?\n[ \t]*\r?\n)/)
    let buf = ''
    const pushOversized = (block: string) => {
      const lines = block.split(/(\r?\n)/)
      let lineBuf = ''
      const flushLineBuf = () => {
        if (!lineBuf) return
        if (lineBuf.length <= maxChars) {
          out.push({ translatable: lineBuf.trim().length > 0, text: lineBuf })
        } else {
          let rem = lineBuf
          while (rem.length > maxChars) {
            let cut = rem.lastIndexOf(' ', maxChars)
            if (cut < Math.floor(maxChars * 0.5)) cut = maxChars
            out.push({ translatable: true, text: rem.slice(0, cut) })
            rem = rem.slice(cut)
          }
          if (rem) out.push({ translatable: rem.trim().length > 0, text: rem })
        }
        lineBuf = ''
      }
      for (const ln of lines) {
        if (lineBuf && lineBuf.length + ln.length > maxChars) {
          flushLineBuf()
        }
        lineBuf += ln
      }
      flushLineBuf()
    }

    const flushBuf = () => {
      if (!buf) return
      if (!buf.trim()) {
        out.push({ translatable: false, text: buf })
      } else if (buf.length > maxChars) {
        pushOversized(buf)
      } else {
        out.push({ translatable: true, text: buf })
      }
      buf = ''
    }

    for (const p of parts) {
      if (buf && buf.length + p.length > maxChars) {
        flushBuf()
      }
      buf += p
    }
    flushBuf()
  }
  return out
}

async function callSync(text: string, target: string): Promise<{ translatedText: string; translated: boolean; cached: boolean; provider: string }> {
  const res: any = await $fetch('/api/translator/sync', {
    method: 'POST',
    body: {
      text,
      sourceLang: props.sourceLang || 'AUTO',
      targetLang: target
    }
  })
  return {
    translatedText: String(res?.translatedText ?? text),
    translated: res?.translated === true,
    cached: res?.cached === true,
    provider: String(res?.provider || '')
  }
}

function resetToOriginal() {
  activeRequestToken += 1
  loading.value = false
  activeLang.value = null
  lastProvider.value = ''
  allCached.value = false
  partialFallback.value = false
  errorMsg.value = ''
  emit('reset')
}

async function runTranslation() {
  const target = targetLang.value
  if (!target || loading.value) return

  errorMsg.value = ''
  partialFallback.value = false

  const cachedEntry = localCache.get(target)
  if (cachedEntry) {
    activeLang.value = target
    lastProvider.value = cachedEntry.provider
    allCached.value = true
    partialFallback.value = cachedEntry.partial
    emit('translated', cachedEntry.payload)
    return
  }

  const reqToken = ++activeRequestToken
  loading.value = true
  progressCurrent.value = 0

  const chunks = splitMarkdownPreservingCode(props.content)
  const translatableBodyCount = chunks.filter((c) => c.translatable).length
  const hasTitle = Boolean(props.title && props.title.trim())
  const hasExcerpt = Boolean(props.excerpt && props.excerpt.trim())
  const totalSteps = translatableBodyCount + (hasTitle ? 1 : 0) + (hasExcerpt ? 1 : 0)
  progressTotal.value = totalSteps

  let translatedOkCount = 0
  let cacheHitCount = 0
  let usedProvider = ''
  let rateLimited = false
  let outTitle = props.title || ''
  let outExcerpt = props.excerpt || ''
  const outParts: string[] = []

  try {
    if (hasTitle) {
      const r = await callSync(props.title.trim(), target)
      if (reqToken !== activeRequestToken) return
      outTitle = r.translatedText
      if (r.translated) {
        translatedOkCount += 1
        if (r.cached) cacheHitCount += 1
        if (r.provider) usedProvider = r.provider
      }
      progressCurrent.value += 1
    }

    if (hasExcerpt) {
      const r = await callSync(props.excerpt.trim(), target)
      if (reqToken !== activeRequestToken) return
      outExcerpt = r.translatedText
      if (r.translated) {
        translatedOkCount += 1
        if (r.cached) cacheHitCount += 1
        if (r.provider) usedProvider = r.provider
      }
      progressCurrent.value += 1
    }

    for (const chunk of chunks) {
      if (!chunk.translatable) {
        outParts.push(chunk.text)
        continue
      }
      const leading = chunk.text.match(/^\s*/)?.[0] || ''
      const trailing = chunk.text.match(/\s*$/)?.[0] || ''
      const core = chunk.text.trim()
      if (!core) {
        outParts.push(chunk.text)
        continue
      }

      const r = await callSync(core, target)
      if (reqToken !== activeRequestToken) return
      if (r.translated) {
        outParts.push(`${leading}${r.translatedText}${trailing}`)
        translatedOkCount += 1
        if (r.cached) cacheHitCount += 1
        if (r.provider) usedProvider = r.provider
      } else {
        outParts.push(chunk.text)
      }
      progressCurrent.value += 1
    }
  } catch (err: any) {
    if (reqToken !== activeRequestToken) return
    const status = Number(err?.statusCode || err?.response?.status || 0)
    if (status === 429) {
      rateLimited = true
    } else if (translatedOkCount === 0) {
      errorMsg.value = t('trBarErr')
    }
  } finally {
    if (reqToken === activeRequestToken) {
      loading.value = false
    }
  }

  if (reqToken !== activeRequestToken) return

  if (rateLimited) {
    errorMsg.value = t('trBarRateLimit')
    if (translatedOkCount === 0) return
  }

  if (translatedOkCount === 0) {
    if (!errorMsg.value) errorMsg.value = t('trBarErr')
    return
  }

  const partial = translatedOkCount < totalSteps
  const payload: TranslatedPayload = {
    lang: target,
    title: outTitle,
    excerpt: outExcerpt,
    content: outParts.join('')
  }
  const fullyCached = cacheHitCount === translatedOkCount

  if (!partial) {
    localCache.set(target, {
      payload,
      provider: usedProvider,
      allCached: fullyCached,
      partial: false
    })
  }

  activeLang.value = target
  lastProvider.value = usedProvider
  allCached.value = fullyCached
  partialFallback.value = partial
  emit('translated', payload)
}
</script>

<template>
  <div
    :class="[
      'mb-8 rounded-xl border px-3.5 py-2.5 font-mono text-xs relative z-10 transition-colors',
      highlightBar
        ? 'bg-cyan-500/10 border-cyan-500/45'
        : 'bg-[#020420] border-slate-800'
    ]"
  >
    <div class="flex flex-wrap items-center justify-between gap-2.5">
      <div class="flex items-center gap-2 text-slate-300 min-w-0">
        <span class="text-cyan-400 shrink-0">&#127760;</span>
        <span v-if="activeLang" class="text-emerald-300 font-bold flex items-center gap-1.5 flex-wrap">
          <span>{{ t('trBarActive') }} {{ activeLangObj.flag }} {{ activeLangObj.label }}</span>
          <span v-if="allCached" class="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
            {{ t('trBarCached') }}
          </span>
          <span v-else-if="lastProvider" class="text-[10px] px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-400 max-w-[220px] truncate">
            {{ lastProvider }}
          </span>
        </span>
        <span v-else-if="highlightBar" class="text-cyan-200 font-bold">
          {{ t('trBarTargetPrefix') }} {{ targetLangObj.flag }} {{ targetLangObj.label }}
        </span>
        <span v-else class="text-slate-400 truncate">
          <strong class="text-slate-200">{{ t('trBarLabel') }}</strong> &middot; {{ t('trBarHint') }}
        </span>
      </div>

      <div class="flex items-center gap-2 shrink-0 flex-wrap">
        <select
          v-model="targetLang"
          :disabled="loading"
          :aria-label="t('trBarSelectAria')"
          class="bg-[#090d16] border border-slate-700 focus:border-cyan-400 text-slate-200 rounded-lg px-2 py-1.5 text-[11px] font-mono outline-none cursor-pointer disabled:opacity-50"
        >
          <option v-for="lang in languages" :key="lang.code" :value="lang.code">
            {{ lang.flag }} {{ lang.code }}
          </option>
        </select>

        <button
          type="button"
          :disabled="loading"
          @click="runTranslation"
          class="px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-60 text-slate-950 font-extrabold text-[11px] border-none cursor-pointer transition-colors whitespace-nowrap"
        >
          <span v-if="loading">{{ t('trBarTranslating') }} {{ progressCurrent }}/{{ progressTotal }}...</span>
          <span v-else>{{ t('trBarBtn') }}</span>
        </button>

        <button
          v-if="activeLang"
          type="button"
          @click="resetToOriginal"
          class="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700 font-bold text-[11px] cursor-pointer transition-colors whitespace-nowrap"
        >
          {{ t('trBarOriginal') }}
        </button>
      </div>
    </div>

    <p v-if="partialFallback" class="mt-2 mb-0 text-[11px] text-amber-300">
      {{ t('trBarPartial') }}
    </p>
    <p v-if="errorMsg" class="mt-2 mb-0 text-[11px] text-rose-400">
      {{ errorMsg }}
    </p>
  </div>
</template>