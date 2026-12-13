export interface PrunedContextResult { pruned: string; originalLength: number; prunedLength: number; savedPercent: number }

export function pruneContextForAgent(raw: string, maxChars = 3200): PrunedContextResult {
  const input = String(raw || "").trim()
  const originalLength = input.length
  if (originalLength === 0) return { pruned: "", originalLength: 0, prunedLength: 0, savedPercent: 0 }
  const codeBlocks: string[] = []
  const withoutCode = input.replace(/```[\s\S]*?```/g, (m) => { codeBlocks.push(m.trim()); return "\n" })
  const cleanNarrative = withoutCode.replace(/\r\n/g, "\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim()
  const joinedCode = codeBlocks.join("\n\n")
  let reconstructed = [cleanNarrative, joinedCode].filter(Boolean).join("\n\n")
  if (reconstructed.length > maxChars) {
    const maxCodeBudget = Math.floor(maxChars * 0.72)
    const safeCode = joinedCode.length > maxCodeBudget ? joinedCode.slice(0, maxCodeBudget) + "\n```" : joinedCode
    const marker = "\n\n/* ... [DKP Lean Context Pruner: sezione intermedia compressa] ... */\n\n"
    const narrativeBudget = Math.max(80, maxChars - safeCode.length - marker.length)
    const headLen = Math.floor(narrativeBudget * 0.65)
    const tailLen = Math.max(0, narrativeBudget - headLen)
    const head = cleanNarrative.slice(0, headLen).trim()
    const tail = tailLen > 0 ? cleanNarrative.slice(-tailLen).trim() : ""
    reconstructed = [head, marker.trim(), safeCode, tail].filter(Boolean).join("\n\n")
  }
  const prunedLength = reconstructed.length
  const savedPercent = originalLength > prunedLength ? Math.round(((originalLength - prunedLength) / originalLength) * 100) : 0
  return { pruned: reconstructed, originalLength, prunedLength, savedPercent }
}
