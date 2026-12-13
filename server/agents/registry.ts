// server/agents/registry.ts
export type DkpAgentId =
  | 'guardian_bot'
  | 'snippet_master'
  | 'security_watch'
  | 'context_pruner'
  | 'pulse_curator'

export interface DkpSubAgentSpec {
  id: DkpAgentId
  role: string
  tier: 'MICRO' | 'STANDARD' | 'HEAVY'
  model: string
  capabilities: string[]
  systemPrompt: string
}

export const DKP_SUBAGENTS: Record<DkpAgentId, DkpSubAgentSpec> = {
  context_pruner: {
    id: 'context_pruner',
    role: 'Deterministic Context & Token Compressor',
    tier: 'MICRO',
    model: 'deterministic-ast-pruner',
    capabilities: ['code-block-extraction', 'noise-reduction', 'token-budgeting'],
    systemPrompt: 'Estrai esclusivamente segnali ad alta densità tecnica prima dell’inferenza.'
  },
  guardian_bot: {
    id: 'guardian_bot',
    role: 'Zero-Trust Edge Firewall & Quarantine Enforcer',
    tier: 'HEAVY',
    model: 'deterministic-firewall-v2',
    capabilities: ['xss-detection', 'sqli-signature', 'shadowban-quarantine'],
    systemPrompt: 'Isola payload malevoli e proteggi la community con audit deterministico.'
  },
  snippet_master: {
    id: 'snippet_master',
    role: 'SAST & Refactoring Specialist',
    tier: 'STANDARD',
    model: 'google/gemini-2.0-flash-001',
    capabilities: ['dom-xss-audit', 'sql-parameterization-check', 'memory-leak-scan'],
    systemPrompt: 'Segnala solo bug reali, vulnerabilità di sicurezza o memory leak con fix concreti.'
  },
  security_watch: {
    id: 'security_watch',
    role: 'CVE & Release Integrity Auditor',
    tier: 'HEAVY',
    model: 'google/gemini-2.5-pro',
    capabilities: ['cve-triage', 'sha256-checklist', 'sweep-report'],
    systemPrompt: 'Verifica integrità delle release, checksum SHA-256 e conformità Zero-Trust.'
  },
  pulse_curator: {
    id: 'pulse_curator',
    role: 'Developer Signal Classifier & Notarizer',
    tier: 'STANDARD',
    model: 'google/gemini-2.0-flash-001',
    capabilities: ['hn-signal-ranking', 'tag-extraction', 'vault-hash-prep'],
    systemPrompt: 'Classifica segnali tecnici (News, Ask, Show, Jobs) e prepara metadati per il Vault.'
  }
}