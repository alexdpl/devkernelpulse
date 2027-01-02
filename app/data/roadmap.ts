// app/data/roadmap.ts
export interface RoadmapMilestone {
  id: string
  quarter: string
  phaseTitle: string
  version: string
  status: 'completed' | 'in-progress' | 'upcoming'
  progress: number
  description: string
  features: string[]
}

export const roadmapMilestones: RoadmapMilestone[] = [
  {
    id: 'q1-2026',
    quarter: 'Q1 2026',
    phaseTitle: 'Architettura Core & Admin Control Center',
    version: 'v2.4-GOLD',
    status: 'completed',
    progress: 100,
    description: 'Consolidamento completo dell\'area riservata Admin su moduli unificati con rotte relative, eliminazione dei redirect e gestione dei cookie di sessione.',
    features: [
      'Standardizzazione Navbar Admin Grid e Control Plane',
      'Persistenza Sessione Admin & Cookie dkp_session',
      'Crawler Engine Pro con pulizia automatica Neon DB',
      'Modulo DKP Shop SaaS & Gestione Licenze .ZIP',
      'Sitemap XML Dinamica con Sync Automatica',
    ],
  },
  {
    id: 'q2-2026',
    quarter: 'Q2 2026',
    phaseTitle: 'AI Repo Scanner & Reputazione S-TIER GOLD',
    version: 'v2.4-GOLD',
    status: 'completed',
    progress: 100,
    description: 'Lancio ufficiale del motore AI Link & Repository Scanner con calcolo dello score, Rank Tier (S-Tier Gold), sistema di reward XP e agente Pulse Nexus.',
    features: [
      'AI Repo Scanner per audit GitHub & Stack Detection',
      'Sistema di Rank Reputazione DKP (S/A/B Tier)',
      'Roadmap automatica di miglioramento del codice con reward XP',
      'Integrazione Agente Pulse Nexus context-aware',
      'Rilascio DKP CLI Toolkit v2.4 e restyling Guidelines',
    ],
  },
  {
    id: 'q3-2026',
    quarter: 'Q3 2026',
    phaseTitle: 'Firewall Live SSE, Code Vault Blog & Enterprise Security',
    version: 'v2.5-GOLD',
    status: 'completed',
    progress: 100,
    description: 'Rilascio delle tecnologie di sicurezza in tempo reale con Firewall Live SSE, potenziamento del Blog Engine con Code Vault & Zen Mode, e gestione API Key.',
    features: [
      'Firewall di Sicurezza con streaming Live SSE (Server-Sent Events)',
      'Blog Engine Pro con Code Vault, Tabelle Markdown & Zen Mode Fullscreen',
      'API Key Management con Rate Limiting Nitro Enterprise',
      'Pipeline CI/CD con GitHub Actions e test E2E Playwright',
      'Integrazione nativa delle transazioni XP su Neon DB Serverless',
    ],
  },
  {
    id: 'q4-2026',
    quarter: 'Q4 2026',
    phaseTitle: 'DKP Kernel v2.6.7 - v2.8.0 Pure SQL: Vault Ledger, Nexus Explorer & Unified XP Sync',
    version: 'v2.8.0-PURE-SQL',
    status: 'completed',
    progress: 100,
    description: 'Unificazione completa del design system, Blockchain Vault Ledger SHA-256, Nexus API Explorer con Session Passthrough, riconciliazione XP self-healing e condivisione cross-network.',
    features: [
      'Blockchain Vault Ledger Unificato (n/blockchain-vault): certificazione SHA-256 concatenata per Editorial Blog, Forum Thread e Developer Tools con verifica live',
      'DKP Nexus API Explorer© con Session Passthrough autenticato e auto-idratazione chiavi dkp_live_...',
      'Single Source of Truth XP & Self-Healing Reconciliation tra users.xp, wallet.xp_balance e xp_transactions',
      'Sentinel Network — Knowledge Dependabot: Sentinel DocKeeper + Sentinel ArchGuard con RBAC dedicato su Neon PostgreSQL',
      'Base SDK v2.8, OpenUI Studio + BEMYAGENT.md e condivisione social estesa (X, LinkedIn, Facebook, WhatsApp, Reddit, Telegram, Email)',
    ],
  },
  {
    id: 'q1-2027',
    quarter: 'Q1 2027',
    phaseTitle: 'Open-Core v2.8.2 (MIT), Dual-Era MCP & Ruflo Orchestration',
    version: 'v2.8.2-NEXT',
    status: 'in-progress',
    progress: 72,
    description: 'Consolidamento dei pacchetti MIT v2.8.2, server remoto MCP dual-era (/api/mcp) e integrazione del motore TypeScript Ruflo nel Sentinel Network©.',
    features: [
      'Rilascio @devkernelpulse/sdk@2.8.2 e @devkernelpulse/cli@2.8.2 (MIT, binari dkp e dkp-mcp) + endpoint POST /api/mcp (revisioni 2026-07-28 e 2025-11-25)',
      'Ruflo Integration: orchestratore multi-agente TypeScript per DocKeeper, ArchGuard e SecuritySentinel',
      'Comunicazione nativa degli agenti tramite @devkernelpulse/sdk@2.8.2 e chiavi dkp_live_... con notarizzazione Vault opt-in (notarize: true)',
      'Marketplace DKP ADS self-service con telemetria trasparente (Visualizzazioni, Click, Ibrido)',
      'Pipeline CI/CD GitHub Actions Node 24 Ready con Workload Identity Federation e gate E2E su Cloud Run',
    ],
  },
  {
    id: 'q2-2027',
    quarter: 'Q2 2027',
    phaseTitle: 'Vision 3.0: Autonomous, Self-Maintaining & Self-Protecting Platform',
    version: 'v3.0-VISION',
    status: 'upcoming',
    progress: 20,
    description: 'Realizzazione della Vision 3.0: DevKernelPulse come piattaforma autonoma, auto-manutenente e auto-protetta guidata dal contratto etico BEMYAGENT.md.',
    features: [
      'Auto-manutenzione continua della Knowledge Base e aggiornamento automatico tutorial obsoleti via Ruflo Swarm',
      'Auto-protezione attiva: rilevamento anomalie, ban istantaneo scanner malevoli e auto-remediation SAST via PR',
      'Sandbox isolata in container WASM per l\'esecuzione sicura di snippet untrusted con certificazione SHA-256',
    ],
  },
  {
    id: 'q3-2027',
    quarter: 'Q3 2027',
    phaseTitle: 'Global VIP Developers Guild & Smart Contract Settlement',
    version: 'v4.0-GUILD',
    status: 'upcoming',
    progress: 0,
    description: 'Classifica globale gamificata con regolamento automatico Web3 per le Bounty e governance DAO della community.',
    features: [
      'Smart Contract Settlement automatico per il pagamento delle Bounty in $PULSE su PR merged',
      'Badge verificati crittograficamente per i contributori Open Source',
      'Governance decentralizzata DAO per votare le nuove feature dell\'ecosistema DKP',
    ],
  },
]