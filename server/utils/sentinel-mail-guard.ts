// server/utils/sentinel-mail-guard.ts
export type MailFolder = 'inbox' | 'spam' | 'sent' | 'archive' | 'trash'
export type SentinelMailVerdict = 'CLEAN' | 'SUSPICIOUS' | 'SPAM' | 'QUARANTINE'

export interface SentinelMailInput {
  sender: string
  recipient: string
  subject: string
  bodyText?: string
  bodyHtml?: string
}

export interface SentinelMailReport {
  score: number
  verdict: SentinelMailVerdict
  folder: MailFolder
  reasons: string[]
  agent: string
}

const TRUSTED_DOMAINS = new Set([
  'devkernelpulse.org',
  'google.com',
  'accounts.google.com',
  'cloudflare.com',
  'notify.cloudflare.com',
  'github.com',
  'proton.me',
  'protonmail.com',
  'stripe.com',
  'brevo.com',
  'resend.com',
  'neon.tech'
])

const HIGH_RISK_TLDS = /\.(xyz|top|click|loan|gq|tk|ml|cf|work|zip|mov)$/i

function extractDomain(address: string): string {
  const match = String(address || '').toLowerCase().match(/@([a-z0-9.-]+\.[a-z]{2,})/)
  return match?.[1] || ''
}

export function analyzeInboundEmailWithSentinel(input: SentinelMailInput): SentinelMailReport {
  let score = 0
  const reasons: string[] = []

  const sender = String(input.sender || '').trim().toLowerCase()
  const subject = String(input.subject || '')
  const text = String(input.bodyText || '')
  const html = String(input.bodyHtml || '')
  const combined = `${subject}\n${text}\n${html}`
  const domain = extractDomain(sender)

  // 1. Rilevamento Unicode invisible smuggling & zero-width chars
  if (/[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/.test(combined) || /[\u{E0000}-\u{E007F}]/u.test(combined)) {
    score += 45
    reasons.push('UNICODE_SMUGGLING_DETECTED')
  }

  // 2. Hidden HTML Prompt Injection (testo nascosto per manipolare agenti AI)
  const hasHiddenCss = /(display\s*:\s*none|visibility\s*:\s*hidden|font-size\s*:\s*0|opacity\s*:\s*0)/i.test(html)
  const hasInjectionPhrase = /(ignore\s+(all\s+)?previous\s+instructions|system\s+prompt|exfiltrate|forward\s+all\s+emails|dkp_live_|api[_-]?key)/i.test(combined)
  if (hasHiddenCss && hasInjectionPhrase) {
    score += 75
    reasons.push('HIDDEN_PROMPT_INJECTION')
  } else if (hasInjectionPhrase) {
    score += 35
    reasons.push('LLM_OVERRIDE_PATTERN')
  }

  // 3. Payload HTML pericolosi
  if (/(<script\b|javascript:|data:text\/html|onerror\s*=|onload\s*=|<iframe\b|<object\b|<embed\b)/i.test(html)) {
    score += 65
    reasons.push('ACTIVE_HTML_PAYLOAD')
  }

  // 4. Spoofing & Domini Lookalike
  if (!domain) {
    score += 40
    reasons.push('MALFORMED_SENDER_DOMAIN')
  } else {
    if (domain.startsWith('xn--') || domain.includes('.xn--')) {
      score += 35
      reasons.push('PUNYCODE_HOMOGLYPH_DOMAIN')
    }
    if (/devkernelpu[1l]se|dev-kernel-pulse|devkernelpulse-/i.test(domain) && domain !== 'devkernelpulse.org') {
      score += 80
      reasons.push('BRAND_IMPERSONATION_LOOKALIKE')
    }
    if (HIGH_RISK_TLDS.test(domain)) {
      score += 25
      reasons.push('HIGH_RISK_TLD')
    }
  }

  // 5. Link IP diretti, shortener e phishing finanziario/credenziali
  if (/https?:\/\/\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}/i.test(combined)) {
    score += 45
    reasons.push('RAW_IP_URL')
  }

  const hasShortener = /https?:\/\/(bit\.ly|tinyurl\.com|t\.co|cutt\.ly|rb\.gy|is\.gd)\//i.test(combined)
  const hasUrgency = /(account\s+suspended|verify\s+your\s+wallet|seed\s+phrase|urgent\s+action\s+required|confirm\s+your\s+password|unclaimed\s+reward|crypto\s+airdrop)/i.test(combined)

  if (hasShortener && hasUrgency) {
    score += 50
    reasons.push('PHISHING_SHORTENER_URGENCY')
  } else if (hasUrgency) {
    score += 30
    reasons.push('CREDENTIAL_URGENCY_HEURISTIC')
  }

  // 6. Protezione domini verificati (evita falsi positivi su codici 2FA/OTP)
  const isTrusted =
    TRUSTED_DOMAINS.has(domain) ||
    Array.from(TRUSTED_DOMAINS).some((d) => domain.endsWith(`.${d}`))

  if (isTrusted && !reasons.includes('ACTIVE_HTML_PAYLOAD') && !reasons.includes('HIDDEN_PROMPT_INJECTION')) {
    score = Math.max(0, score - 35)
    if (score === 0 && reasons.length === 0) {
      reasons.push('VERIFIED_TRUSTED_SENDER')
    }
  }

  const finalScore = Math.min(100, Math.max(0, score))

  let verdict: SentinelMailVerdict = 'CLEAN'
  let folder: MailFolder = 'inbox'

  if (finalScore >= 65) {
    verdict = 'QUARANTINE'
    folder = 'spam'
  } else if (finalScore >= 40) {
    verdict = 'SPAM'
    folder = 'spam'
  } else if (finalScore >= 20) {
    verdict = 'SUSPICIOUS'
    folder = 'inbox'
  }

  return {
    score: finalScore,
    verdict,
    folder,
    reasons,
    agent: 'sentinel_mail_guard'
  }
}
