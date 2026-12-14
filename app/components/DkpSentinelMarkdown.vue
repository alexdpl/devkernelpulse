<!-- app/components/DkpSentinelMarkdown.vue -->
<script setup lang="ts">
import { computed } from 'vue'
import { safeUrl } from '~/utils/dkpMarkdown'

const props = defineProps<{
  content: string
}>()

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

const formattedHtml = computed(() => {
  let text = String(props.content || '').trim()
  if (!text) return ''

  // 1. Normalizza CRLF e decodifica \n escapati solo se su singola riga (prima di estrarre il codice)
  text = text.replace(/\r\n/g, '\n')
  if (!/\n/.test(text) && /\\n/.test(text)) {
    text = text.replace(/\\n/g, '\n')
  }
  text = text.replace(/^```(?:markdown|md)?\s*\n([\s\S]*?)\n```$/i, '$1').trim()

  // 2. Estrai blocchi codice ```lang ... ```
  const codeBlocks: string[] = []
  text = text.replace(/```([a-zA-Z0-9_+#.-]*)[ \t]*\n([\s\S]*?)```/g, (_, lang, code) => {
    const idx = codeBlocks.length
    const cleanLangRaw = String(lang || '').replace(/[^a-zA-Z0-9_+#.-]/g, '').toLowerCase()
    const cleanLangLabel = escapeHtml((cleanLangRaw || 'code').toUpperCase())
    const languageClass = cleanLangRaw && cleanLangRaw !== 'code' ? `language-${cleanLangRaw}` : 'language-none'
    const cleanCode = escapeHtml(String(code || '').replace(/\n$/, ''))
    codeBlocks.push(
      `<div class="my-3 rounded-xl overflow-hidden border border-cyan-500/30 bg-[#020617]">` +
        `<div class="px-3 py-1 bg-[#090e1c] border-b border-slate-800 text-[10px] font-mono font-bold text-cyan-300 flex items-center justify-between">` +
          `<span>${cleanLangLabel}</span><span>SENTINEL VERIFIED</span>` +
        `</div>` +
        `<pre class="p-3.5 m-0 overflow-x-auto text-xs font-mono text-emerald-300 leading-relaxed ${languageClass}"><code class="${languageClass}">${cleanCode}</code></pre>` + `</div>` ); return `@@DKP_CODE_${idx}@@`
  })

  // 3. Escape HTML
  text = escapeHtml(text.replace(/\\n/g, '\n'))

  // 4. Inline code `...` (protetto prima di grassetto/corsivo/link)
  const inlineCodes: string[] = []
  text = text.replace(/``([^\n]+?)``|`([^`\n]+)`/g, (_, dCode, sCode) => { const code = (dCode !== undefined ? dCode : sCode).trim();
    const idx = inlineCodes.length
    inlineCodes.push(
      `<code class="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700/80 text-cyan-300 font-mono text-[11px]">${code}</code>`
    )
    return `@@DKP_INLINE_${idx}@@`
  })

  // 5. Titoli Markdown (###, ##, #) e Blockquote > ...
  text = text.replace(/^###\s+(.+)$/gm, '<h4 class="text-sm sm:text-base font-extrabold text-cyan-300 font-mono mt-3 mb-1.5">$1</h4>')
  text = text.replace(/^##\s+(.+)$/gm, '<h3 class="text-base font-extrabold text-emerald-300 font-mono mt-4 mb-2">$1</h3>')
  text = text.replace(/^#\s+(.+)$/gm, '<h3 class="text-base font-extrabold text-white font-mono mt-4 mb-2">$1</h3>')
  text = text.replace(/^&gt;\s+(.+)$/gm, '<blockquote class="border-l-2 border-violet-400 pl-3 py-1 my-2 text-violet-200 bg-violet-500/10 rounded-r-lg text-xs">$1</blockquote>')

  // 6. Liste puntate (-, *, •) e numerate (1.) PRIMA del corsivo *...*
  const lines = text.split('\n')
  const out: string[] = []
  let inUl = false
  let inOl = false

  for (const line of lines) {
    const ulMatch = line.match(/^\s*[-*•]\s+(.+)$/)
    const olMatch = line.match(/^\s*\d+\.\s+(.+)$/)

    if (ulMatch) {
      if (inOl) { out.push('</ol>'); inOl = false }
      if (!inUl) { out.push('<ul class="list-disc pl-5 my-2 space-y-1.5 text-slate-200">'); inUl = true }
      out.push(`<li>${ulMatch[1]}</li>`)
    } else if (olMatch) {
      if (inUl) { out.push('</ul>'); inUl = false }
      if (!inOl) { out.push('<ol class="list-decimal pl-5 my-2 space-y-1.5 text-slate-200">'); inOl = true }
      out.push(`<li>${olMatch[1]}</li>`)
    } else {
      if (inUl) { out.push('</ul>'); inUl = false }
      if (inOl) { out.push('</ol>'); inOl = false }
      if (line.trim() === '') {
        out.push('<div class="h-1.5"></div>')
      } else if (line.startsWith('<h') || line.startsWith('<blockquote') || line.startsWith('@@DKP_CODE_')) {
        out.push(line)
      } else {
        out.push(`<p class="m-0 leading-relaxed text-slate-200">${line}</p>`)
      }
    }
  }
  if (inUl) out.push('</ul>')
  if (inOl) out.push('</ol>')

  let finalHtml = out.join('\n')

  // 7. Link Markdown [label](url) protetti prima dell'auto-link URL
  const mdLinks: string[] = []
  finalHtml = finalHtml.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label: string, href: string) => {
    const idx = mdLinks.length
    mdLinks.push(
      `<a href="${safeUrl(href)}" target="_blank" rel="noopener noreferrer" class="text-cyan-300 hover:text-emerald-300 underline break-all">${label}</a>`
    )
    return `@@DKP_LINK_${idx}@@`
  })

  // 8. Auto-link URL https://...
  finalHtml = finalHtml.replace(
    /(https?:\/\/[^\s<)]+)/g,
    '<a href="$1" target="_blank" rel="noopener noreferrer" class="text-cyan-300 hover:text-emerald-300 underline break-all">$1</a>'
  )

  // 9. Grassetto **...** e Corsivo *...*
  finalHtml = finalHtml.replace(/\*\*([^*]+?)\*\*/g, '<strong class="text-white font-bold">$1</strong>')
  finalHtml = finalHtml.replace(/(^|[^*])\*([^*\n]+?)\*/g, '$1<em class="text-slate-300 italic">$2</em>')

  mdLinks.forEach((linkHtml, i) => {
    finalHtml = finalHtml.replace(`@@DKP_LINK_${i}@@`, () => linkHtml)
  })
  inlineCodes.forEach((codeHtml, i) => {
    finalHtml = finalHtml.replace(`@@DKP_INLINE_${i}@@`, () => codeHtml)
  })
  codeBlocks.forEach((block, i) => {
    finalHtml = finalHtml.replace(`@@DKP_CODE_${i}@@`, () => block)
  })

  return finalHtml
})
</script>

<template>
  <div class="dkp-sentinel-markdown text-xs sm:text-sm space-y-1.5 break-words" v-html="formattedHtml"></div>
</template>