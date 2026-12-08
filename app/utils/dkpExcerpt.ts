// app/utils/dkpExcerpt.ts
export function sanitizeDkpExcerpt(raw: unknown, maxLen = 260): string {
  let text = String(raw || '').trim()
  if (!text) return ''

  // Decodifica entità HTML comuni prima della pulizia
  text = text
    .replace(/&#0*96;|&#x0*60;|&grave;/gi, '`')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")

  // Estrae eventuale codice di fallback se il post è composto solo da un blocco codice
  let codeFallback = ''
  const firstCodeMatch = text.match(/```[a-zA-Z0-9_-]*\s*([\s\S]*?)(?:```|$)/)
  if (firstCodeMatch && firstCodeMatch[1]) {
    const firstMeaningfulLine = firstCodeMatch[1]
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find((l) => l && !l.startsWith('//') && !l.startsWith('#!') && l !== '{' && l !== '}')
    if (firstMeaningfulLine) {
      codeFallback = firstMeaningfulLine.slice(0, 120)
    }
  }

  // Rimuove blocchi di codice chiusi e NON chiusi (troncati dal DB)
  text = text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/```[\s\S]*$/g, ' ')
    .replace(/~~~[\s\S]*?~~~/g, ' ')
    .replace(/~~~[\s\S]*$/g, ' ')

  // Rimuove inline code backticks mantenendo il contenuto
  text = text.replace(/`+([^`\r\n]+?)`+/g, '$1').replace(/`+/g, '')

  // Rimuove immagini e converte link markdown [label](url) -> label
  text = text
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*$/g, '$1')

  // Rimuove tag HTML e marker Markdown residui
  text = text
    .replace(/<\/?[^>]+(>|$)/g, ' ')
    .replace(/(^|\s)#{1,6}\s+/g, '$1')
    .replace(/(\*\*|__|~~|\*|_)/g, '')
    .replace(/^\s*>+\s?/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim()

  if (!text && codeFallback) {
    text = `Snippet: ${codeFallback}`
  }

  if (text.length <= maxLen) return text
  const sliced = text.slice(0, maxLen - 1)
  const lastSpace = sliced.lastIndexOf(' ')
  return `${(lastSpace > maxLen * 0.6 ? sliced.slice(0, lastSpace) : sliced).trimEnd()}…`
}
