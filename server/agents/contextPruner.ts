// server/agents/contextPruner.ts
export interface PrunedContextResult {
  pruned: string
  originalLength: number
  prunedLength: number
  savedPercent: number
}

export function pruneContextForAgent(raw: string, maxChars = 3200): PrunedContextResult {
  const input = String(raw || '').trim()
  const originalLength = input.length
  if (originalLength === 0) {
    return { pruned: '', originalLength: 0, prunedLength: 0, savedPercent: 0 }
  }

  // Preserva integralmente i blocchi di codice e comprime il testo narrativo ridondante
  const codeBlocks: string[] = []
  const withPlaceholders = input.replace(/```[\s\S]*?```/g, (match) => {
    const idx = codeBlocks.push(match.trim()) - 1
    return `\n__DKP_CODE_BLOCK_${idx}__\n`
  })

  const cleanedNarrative = withPlaceholders
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()

  let reconstructed = cleanedNarrative.replace(/__DKP_CODE_BLOCK_(\d+)__/g, (_, idx) => {
    return codeBlocks[Number(idx)] || ''
  })

  if (reconstructed.length > maxChars) {
    const headLen = Math.floor(maxChars * 0.68)
    const tailLen = Math.floor(maxChars * 0.28)
    reconstructed =
      reconstructed.slice(0, headLen) +
      '\n\n/* ... [DKP Lean Context Pruner: sezione intermedia compressa] ... */\n\n' +
      reconstructed.slice(-tailLen)
  }

  const prunedLength = reconstructed.length
  const savedPercent = originalLength > prunedLength
    ? Math.round(((originalLength - prunedLength) / originalLength) * 100)
    : 0

  return { pruned: reconstructed, originalLength, prunedLength, savedPercent }
}