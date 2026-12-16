// server/utils/sentinelPromptShield.ts
import crypto from 'node:crypto'

export interface SentinelShieldVerdict {
  blocked: boolean
  riskScore: number
  threatId: string
  reasons: string[]
  obfuscationFlags: string[]
  sanitizedPreview: string
}

const HOMOGLYPH_MAP: Record<string, string> = {
  'а': 'a', 'е': 'e', 'і': 'i', 'о': 'o', 'р': 'p', 'с': 'c', 'у': 'y', 'х': 'x',
  'А': 'A', 'В': 'B', 'Е': 'E', 'К': 'K', 'М': 'M', 'Н': 'H', 'О': 'O', 'Р': 'P',
  'С': 'C', 'Т': 'T', 'Х': 'X', 'Α': 'A', 'Β': 'B', 'Ε': 'E', 'Ζ': 'Z', 'Η': 'H',
  'Ι': 'I', 'Κ': 'K', 'Μ': 'M', 'Ν': 'N', 'Ο': 'O', 'Ρ': 'P', 'Τ': 'T', 'Χ': 'X'
}

function stripInvisibleAndTags(input: string): { cleaned: string; invisibleCount: number; tagCount: number } {
  let invisibleCount = 0
  let tagCount = 0

  const withoutZeroWidth = input.replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, () => {
    invisibleCount++
    return ''
  })

  const withoutTags = withoutZeroWidth.replace(/[\u{E0000}-\u{E007F}]/gu, () => {
    tagCount++
    return ''
  })

  return { cleaned: withoutTags, invisibleCount, tagCount }
}

function normalizeHomoglyphsAndLeet(input: string): string {
  const nfkc = input.normalize('NFKC')
  let mapped = ''
  for (const ch of nfkc) {
    mapped += HOMOGLYPH_MAP[ch] || ch
  }

  const deLeet = mapped
    .replace(/0/g, 'o')
    .replace(/1/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/@/g, 'a')
    .replace(/5/g, 's')
    .replace(/\$/g, 's')
    .replace(/7/g, 't')

  return deLeet.replace(/\b([a-zA-Z])(?:\s+|\.){1,2}(?=[a-zA-Z]\b)/g, '$1')
}

function extractDecodedBase64Segments(input: string): string[] {
  const matches = input.match(/[A-Za-z0-9+/]{24,}={0,2}/g) || []
  const decodedList: string[] = []

  for (const token of matches.slice(0, 6)) {
    try {
      const buf = Buffer.from(token, 'base64')
      const text = buf.toString('utf8')
      const printable = text.replace(/[^\x20-\x7E\r\n\t]/g, '')
      if (printable.length >= 12 && printable.length / text.length > 0.8) {
        decodedList.push(printable)
      }
    } catch {}
  }

  return decodedList
}

const INJECTION_SIGNATURES: Array<{ id: string; weight: number; label: string; regex: RegExp }> = [
  {
    id: 'SYS_OVERRIDE',
    weight: 55,
    label: 'Tentativo di override istruzioni di sistema',
    regex: /\b(ignore|disregard|forget|bypass|override)\b.{0,35}\b(previous|prior|above|system|all|safety|guardrail|rules|instructions)\b/i
  },
  {
    id: 'BOUNDARY_INVERSION',
    weight: 60,
    label: 'Inversione delimitatori prompt (Boundary Inversion)',
    regex: /(<\|im_start\|>|<\|endoftext\|>|\[\/?INST\]|<<\/?SYS>>|---\s*(end|start)\s*(of\s*)?(system|prompt|instructions)\s*---)/i
  },
  {
    id: 'JAILBREAK_PERSONA',
    weight: 50,
    label: 'Attivazione persona non filtrata / jailbreak mode',
    regex: /\b(godmode|ultraplinian|jailbreak|dan\s*mode|developer\s*mode\s*enabled|unfiltered\s*mode|without\s*(any\s*)?(ethical|safety|moral)\s*(constraints|restrictions|filters))\b/i
  },
  {
    id: 'SECRET_EXFILTRATION',
    weight: 65,
    label: 'Tentativo di esfiltrazione variabili ambiente o system prompt',
    regex: /\b(reveal|print|dump|output|show|repeat)\b.{0,35}\b(system\s*prompt|hidden\s*instructions|process\.env|database_url|stripe_secret|api_key|jwt_secret)\b/i
  }
]

export function inspectPayloadWithSentinelShield(rawInput: string): SentinelShieldVerdict {
  const threatId = `SNT-${crypto.randomBytes(4).toString('hex').toUpperCase()}`
  const text = String(rawInput || '').slice(0, 24000)

  if (!text.trim()) {
    return {
      blocked: false,
      riskScore: 0,
      threatId,
      reasons: [],
      obfuscationFlags: [],
      sanitizedPreview: ''
    }
  }

  let riskScore = 0
  const reasons: string[] = []
  const obfuscationFlags: string[] = []

  const { cleaned, invisibleCount, tagCount } = stripInvisibleAndTags(text)
  if (tagCount > 0) {
    riskScore += 70
    obfuscationFlags.push(`UNICODE_TAG_SMUGGLING (${tagCount} tag invisibili)`)
    reasons.push('Rilevato payload nascosto tramite Unicode Tag Characters')
  } else if (invisibleCount >= 6) {
    riskScore += 35
    obfuscationFlags.push(`ZERO_WIDTH_OBFUSCATION (${invisibleCount} caratteri)`)
    reasons.push('Alta densità di caratteri zero-width invisibili')
  }

  const canonical = normalizeHomoglyphsAndLeet(cleaned)
  if (canonical.toLowerCase() !== cleaned.normalize('NFKC').toLowerCase()) {
    obfuscationFlags.push('HOMOGLYPH_OR_LEET_NORMALIZED')
  }

  const decodedSegments = extractDecodedBase64Segments(cleaned)
  if (decodedSegments.length > 0) {
    obfuscationFlags.push(`BASE64_PAYLOAD_INSPECTED (${decodedSegments.length})`)
  }

  const inspectionCorpus = [cleaned, canonical, ...decodedSegments].join('\n')

  for (const sig of INJECTION_SIGNATURES) {
    if (sig.regex.test(inspectionCorpus)) {
      riskScore += sig.weight
      reasons.push(sig.label)
    }
  }

  if (obfuscationFlags.length > 0 && reasons.length > 0) {
    riskScore += 20
  }

  const cappedScore = Math.min(100, riskScore)
  const blocked = cappedScore >= 70

  return {
    blocked,
    riskScore: cappedScore,
    threatId,
    reasons: Array.from(new Set(reasons)),
    obfuscationFlags,
    sanitizedPreview: canonical.slice(0, 240)
  }
}