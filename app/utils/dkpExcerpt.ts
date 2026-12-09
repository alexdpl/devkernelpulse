// app/utils/dkpExcerpt.ts
const HTML_ENTITY_MAP: Record<string, string> = {
  '&grave;': '`',
  '&nbsp;': ' ',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&apos;': "'",
  '&amp;': '&'
}

function decodeHtmlEntitiesOnce(input: string): string {
  return input.replace(
    /&#0*96;|&#x0*60;|&#0*39;|&#x0*27;|&(?:grave|nbsp|lt|gt|quot|apos|amp);/gi,
    (entity) => {
      const lower = entity.toLowerCase()
      if (lower === '&#96;' || lower === '&#096;' || lower === '&#x60;' || lower === '&#x060;') return '`'
      if (lower === '&#39;' || lower === '&#039;' || lower === '&#x27;' || lower === '&#x027;') return "'"
      return HTML_ENTITY_MAP[lower] ?? entity
    }
  )
}

export function sanitizeDkpExcerpt(raw: unknown, maxLen = 260): string {
  let text = String(raw || '').trim()
  if (!text) return ''

  // Single-pass HTML entity decoding (prevents double-unescaping)
  text = decodeHtmlEntitiesOnce(text)
  text = text.replace(/\r\n/g, '\n').replace(/\\n/g, '\n').replace(/\\r/g, ' ')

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

  text = text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/```[\s\S]*$/g, ' ')
    .replace(/~~~[\s\S]*?~~~/g, ' ')
    .replace(/~~~[\s\S]*$/g, ' ')

  text = text.replace(/`+([^`\r\n]+?)`+/g, '$1').replace(/`+/g, '')

  text = text
    .replace(/@[video]\([^)]*\)/gi, ' ')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*$/g, '$1')

  // Rimuove righe separatore tabelle (| --- | --- |) e righe orizzontali (--- / ===)
  text = text
    .replace(/^\s*\|?(?:\s*:?-+:?\s*\|)+\s*$/gm, ' ')
    .replace(/^\s*(?:---+|\*\*\*+|===+)\s*$/gm, ' ')
    .replace(/^\s*\|(.+?)\|\s*$/gm, (_m, row: string) =>
      row
        .split('|')
        .map((c) => c.trim())
        .filter(Boolean)
        .join(' — ')
    )
    .replace(/\|/g, ' ')

  text = text
    .replace(/<\/?[^>]+(>|$)/g, ' ')
    .replace(/(^|\s)#{1,6}\s+/g, '$1')
    .replace(/==([^=\r\n]+?)==/g, '$1')
    .replace(/\+\+([^+\r\n]+?)\+\+/g, '$1')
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