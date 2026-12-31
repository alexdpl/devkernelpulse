<!-- app/pages/[lang]/blog/[slug].vue -->
<script setup lang="ts">
import { ref, computed, watch, nextTick } from 'vue'
import { setResponseStatus } from 'h3'
import DkpLayout from '~/components/DkpLayout.vue'
import { useDkpTranslator } from '~/composables/useDkpTranslator'
import { useDynamicPrism } from '~/composables/useDynamicPrism'

definePageMeta({
  validate: (route) => /^(en|es|fr|de|ja|zh|pt|pl)$/.test(String(route.params.lang || ''))
})

const route = useRoute()
const event = import.meta.server ? useRequestEvent() : undefined
const { currentLang, languages, setLanguage } = useDkpTranslator()
const { highlightDomElement, ensurePrismLanguages, extractLanguagesFromMarkdown, prismRegistryVersion } = useDynamicPrism()
useCodeCopy()

const langParam = computed(() => String(route.params.lang || 'en').toLowerCase())
const langCode = computed(() => langParam.value.toUpperCase())
const slugParam = computed(() => String(route.params.slug || '').trim())
const originalPath = computed(() => `/blog/${encodeURIComponent(slugParam.value)}`)
const langMeta = computed(() => languages.find((l) => l.code === langCode.value) || languages[1] || languages[0])

currentLang.value = langCode.value
watch(langCode, (code) => {
  currentLang.value = code
})

const { data: res } = await useAsyncData(
  () => `dkp-loc-blog-${langCode.value}-${slugParam.value}`,
  () => $fetch<any>(`/api/translator/content?type=blog_post&slug=${encodeURIComponent(slugParam.value)}&lang=${encodeURIComponent(langCode.value)}`).catch(() => null)
)

const found = computed(() => Boolean(res.value?.found && res.value?.translation))
const source = computed(() => res.value?.source || null)
const translation = computed(() => res.value?.translation || null)
const verifiedLocales = computed<string[]>(() =>
  Array.isArray(res.value?.verifiedLocales) ? res.value.verifiedLocales : []
)

if (import.meta.server && event && !found.value) {
  setResponseStatus(event, 404)
}

const articleBodyRef = ref<HTMLElement | null>(null)
const parsedContent = computed(() => {
  void prismRegistryVersion.value
  const raw = String(translation.value?.content || '')
  if (!raw) return ''
  const deduped = raw.replace(/^\s*#\s+[^\r\n]+\r?\n*/, '')
  extractLanguagesFromMarkdown(deduped)
  return parseDkpMarkdown(deduped)
})
const sanitizedContent = computed(() => sanitizeBlogHtml(parsedContent.value, { downgradeH1ToH2: true }))

async function applyPrism() {
  if (!import.meta.client || !found.value) return
  await nextTick()
  const mdLangs = extractLanguagesFromMarkdown(String(translation.value?.content || ''))
  if (mdLangs.length > 0) await ensurePrismLanguages(mdLangs)
  await highlightDomElement(articleBodyRef.value || document)
}

watch([sanitizedContent, prismRegistryVersion], () => {
  void applyPrism()
})

const seoTitle = computed(() =>
  found.value && translation.value?.title
    ? `${translation.value.title} — ${source.value?.category || 'Engineering'} | DevKernelPulse`
    : 'Translation not available | DevKernelPulse'
)
const seoDescription = computed(() => {
  const raw = String(translation.value?.excerpt || translation.value?.content || '')
  return stripMarkdownForSeo(raw, 160) || 'Verified technical article translated from DevKernelPulse Italian original.'
})

useDkpSeo({
  title: seoTitle,
  description: seoDescription,
  type: 'article',
  noindex: computed(() => !found.value),
  locale: langCode,
  alternateLocales: verifiedLocales,
  publishedTime: computed(() => source.value?.createdAt || undefined),
  modifiedTime: computed(() => translation.value?.updatedAt || source.value?.updatedAt || undefined),
  section: computed(() => source.value?.category || 'Engineering'),
  notarizationHash: computed(() => source.value?.vaultHash || undefined),
  canonicalPath: computed(() => `/${langParam.value}/blog/${encodeURIComponent(slugParam.value)}`)
})
</script>

<template>
  <DkpLayout>
    <div class="max-w-4xl mx-auto px-4 sm:px-6 py-10 font-sans">
      <div v-if="!found" class="bg-[#090d16] border border-slate-800 rounded-2xl p-8 text-center space-y-4">
        <p class="font-mono text-xs uppercase tracking-widest text-amber-400 m-0">404 &middot; {{ langMeta.flag }} {{ langMeta.label }}</p>
        <h1 class="text-2xl font-extrabold text-white m-0">Translation not yet available</h1>
        <p class="text-sm text-slate-400 max-w-xl mx-auto m-0">
          This article has not been pre-translated into {{ langMeta.label }} yet. Read the official Italian version (you can translate it on demand from the toolbar).
        </p>
        <div class="pt-2 flex flex-wrap items-center justify-center gap-3">
          <NuxtLink
            v-if="!res?.notFoundSource"
            :to="originalPath"
            @click="setLanguage('IT', { syncRoute: false })"
            class="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-mono font-extrabold text-xs no-underline transition-colors"
          >
            🇮🇹 Read Italian Original
          </NuxtLink>
          <NuxtLink
            to="/blog"
            @click="setLanguage('IT', { syncRoute: false })"
            class="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 font-mono font-bold text-xs no-underline transition-colors"
          >
            Blog Editorial Hub
          </NuxtLink>
        </div>
      </div>

      <article v-else class="bg-[#090d16] border border-slate-800 rounded-2xl p-6 sm:p-10 shadow-2xl">
        <div class="flex flex-wrap items-center justify-between gap-3 mb-6 pb-4 border-b border-slate-800/80 font-mono text-xs">
          <div class="flex flex-wrap items-center gap-2">
            <span class="px-2.5 py-1 rounded-lg bg-cyan-500/15 border border-cyan-500/40 text-cyan-200 font-bold">
              {{ langMeta.flag }} {{ langMeta.label }}
            </span>
            <NuxtLink
              :to="originalPath"
              @click="setLanguage('IT', { syncRoute: false })"
              class="px-2.5 py-1 rounded-lg bg-[#020420] border border-slate-700 hover:border-emerald-400 text-emerald-300 font-bold no-underline transition-colors"
            >
              🇮🇹 Original (IT)
            </NuxtLink>
          </div>

          <div v-if="verifiedLocales.length > 1" class="flex flex-wrap items-center gap-1.5">
            <NuxtLink
              v-for="loc in verifiedLocales"
              :key="loc"
              :to="`/${loc.toLowerCase()}/blog/${encodeURIComponent(slugParam)}`"
              :class="[
                'px-2 py-0.5 rounded text-[11px] font-bold no-underline border transition-colors',
                loc === langCode
                  ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                  : 'bg-[#020420] text-slate-300 border-slate-700 hover:border-cyan-400 hover:text-white'
              ]"
            >
              {{ loc }}
            </NuxtLink>
          </div>
        </div>

        <h1 class="text-3xl md:text-5xl font-black text-white mb-6 leading-tight mt-0">
          {{ translation.title || source?.title }}
        </h1>

        <div class="text-xs text-slate-400 font-mono flex flex-wrap items-center gap-3 mb-8">
          <span v-if="source?.category" class="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300">
            {{ source.category }}
          </span>
          <span v-if="translation?.updatedAt">
            Updated {{ new Date(translation.updatedAt).toLocaleDateString(langMeta.htmlLang) }}
          </span>
          <span v-if="translation?.provider" class="text-slate-500 truncate max-w-[260px]">
            {{ translation.provider }}
          </span>
        </div>

        <p
          v-if="translation?.excerpt"
          class="text-sky-400 font-semibold text-lg leading-relaxed mb-8 border-l-4 border-sky-400 pl-4"
        >
          {{ translation.excerpt }}
        </p>

        <div
          ref="articleBodyRef"
          class="post-content prose prose-invert max-w-none text-slate-200 mb-10 dkp-preview-content"
          v-html="sanitizedContent"
        ></div>

        <div class="pt-6 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3 font-mono text-xs text-slate-400">
          <span>Official source language: Italian (DevKernelPulse)</span>
          <NuxtLink
            :to="originalPath"
            @click="setLanguage('IT', { syncRoute: false })"
            class="text-emerald-400 hover:text-emerald-300 font-bold no-underline"
          >
            View original Italian article &rarr;
          </NuxtLink>
        </div>
      </article>
    </div>
  </DkpLayout>
</template>