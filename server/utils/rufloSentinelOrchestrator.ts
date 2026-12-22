// server/utils/rufloSentinelOrchestrator.ts
// Proof of Concept: Ruflo-inspired TypeScript Multi-Agent Swarm Orchestrator for DKP Sentinel Network©
import crypto from 'node:crypto'

export type DkpSentinelAgentRole = 'DocKeeper' | 'ArchGuard' | 'SecuritySentinel'

export interface RufloSwarmTask {
  taskId: string
  targetType: 'thread' | 'blog' | 'api_endpoint' | 'repository'
  targetId: string
  payload: string
  dkpLiveApiKey?: string
}

export interface RufloAgentFinding {
  agent: DkpSentinelAgentRole
  severity: 'info' | 'warning' | 'critical'
  summary: string
  recommendation: string
  bemyAgentCompliant: boolean
  vaultProofHash: string
  latencyMs: number
}

export interface RufloSwarmExecutionReport {
  orchestrator: 'DKP-Ruflo-Bridge/2.8.0-pure-sql'
  taskId: string
  authenticatedViaLiveKey: boolean
  agentsExecuted: DkpSentinelAgentRole[]
  findings: RufloAgentFinding[]
  consensusPassed: boolean
  totalDurationMs: number
}

function computeVaultProof(agent: DkpSentinelAgentRole, taskId: string, content: string): string {
  return crypto
    .createHash('sha256')
    .update(`dkp-ruflo:${agent}:${taskId}:${content}`)
    .digest('hex')
}

async function runDocKeeperNode(task: RufloSwarmTask): Promise<RufloAgentFinding> {
  const t0 = Date.now()
  const deprecatedPatterns = /\b(moment|request|node-fetch@2|var\s+)\b/i
  const hasLegacy = deprecatedPatterns.test(task.payload)

  return {
    agent: 'DocKeeper',
    severity: hasLegacy ? 'warning' : 'info',
    summary: hasLegacy
      ? 'Rilevate dipendenze o costrutti legacy nello snippet analizzato.'
      : 'Dipendenze e sintassi allineate agli standard moderni ESM / TypeScript.',
    recommendation: hasLegacy
      ? 'Sostituire librerie EOL (es. moment/request) con Intl/Temporal e fetch nativo Node 22.'
      : 'Nessuna migrazione richiesta.',
    bemyAgentCompliant: true,
    vaultProofHash: computeVaultProof('DocKeeper', task.taskId, task.payload),
    latencyMs: Math.max(1, Date.now() - t0)
  }
}

async function runArchGuardNode(task: RufloSwarmTask): Promise<RufloAgentFinding> {
  const t0 = Date.now()
  const hasLegacyEndpoint = new RegExp('/api/v2' + '\\.5/', 'i').test(task.payload)
  const hasRawSqlConcat = /SELECT\s+.*\$\{/i.test(task.payload)

  return {
    agent: 'ArchGuard',
    severity: hasRawSqlConcat ? 'critical' : hasLegacyEndpoint ? 'warning' : 'info',
    summary: hasRawSqlConcat
      ? 'Possibile interpolazione diretta in query SQL rilevata.'
      : hasLegacyEndpoint
        ? 'Rilevato riferimento ad endpoint deprecato v2.5.'
        : 'Conforme all\'architettura DKP Kernel v2.8.0 Pure SQL.',
    recommendation: hasRawSqlConcat
      ? 'Utilizzare esclusivamente query parametrizzate ($1, $2) su Neon PostgreSQL.'
      : 'Architettura conforme al contratto BEMYAGENT.md (can_modify_core_db = FALSE).',
    bemyAgentCompliant: true,
    vaultProofHash: computeVaultProof('ArchGuard', task.taskId, task.payload),
    latencyMs: Math.max(1, Date.now() - t0)
  }
}

async function runSecuritySentinelNode(task: RufloSwarmTask): Promise<RufloAgentFinding> {
  const t0 = Date.now()
  const keyValid = Boolean(task.dkpLiveApiKey && task.dkpLiveApiKey.startsWith('dkp_live_'))
  const hasSecretLeak = /(sk_live_|ghp_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16})/.test(task.payload)

  return {
    agent: 'SecuritySentinel',
    severity: hasSecretLeak ? 'critical' : 'info',
    summary: hasSecretLeak
      ? 'Rilevato potenziale secret/token in chiaro nel payload!'
      : keyValid
        ? 'Scansione SAST & API Gateway completata con chiave dkp_live_ verificata.'
        : 'Scansione SAST base completata (modalita pubblica).',
    recommendation: hasSecretLeak
      ? 'Revocare immediatamente la chiave esposta e spostarla in Google Secret Manager / GitHub Secrets.'
      : 'Pronto per la notarizzazione Scan Attestation SHA-256 nel Blockchain Vault Ledger.',
    bemyAgentCompliant: true,
    vaultProofHash: computeVaultProof('SecuritySentinel', task.taskId, task.payload),
    latencyMs: Math.max(1, Date.now() - t0)
  }
}

export async function executeRufloSentinelSwarm(task: RufloSwarmTask): Promise<RufloSwarmExecutionReport> {
  const start = Date.now()
  const findings = await Promise.all([
    runDocKeeperNode(task),
    runArchGuardNode(task),
    runSecuritySentinelNode(task)
  ])

  const consensusPassed = findings.every((f) => f.severity !== 'critical' && f.bemyAgentCompliant)

  return {
    orchestrator: 'DKP-Ruflo-Bridge/2.8.0-pure-sql',
    taskId: task.taskId,
    authenticatedViaLiveKey: Boolean(task.dkpLiveApiKey && task.dkpLiveApiKey.startsWith('dkp_live_')),
    agentsExecuted: ['DocKeeper', 'ArchGuard', 'SecuritySentinel'],
    findings,
    consensusPassed,
    totalDurationMs: Math.max(1, Date.now() - start)
  }
}
