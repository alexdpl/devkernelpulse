![DevKernelPulse v2.8.0 Pure SQL Next](docs/cover-dkp-v.2.6/cover.svg)

# DevKernelPulse — DKP Kernel v2.8.0 Pure SQL Next

**DevKernelPulse** ([https://devkernelpulse.org](https://devkernelpulse.org)) is an engineering community platform, editorial hub, and SaaS ecosystem running on **DKP Kernel v2.8.0 Pure SQL Next** on **Google Cloud Run** (\europe-west4\) and **Neon PostgreSQL (Pure SQL)**.

## Core Architecture (v2.8.0 Pure SQL Next)
- **Pure SQL Engine**: Direct parameterized SQL queries on Neon PostgreSQL; zero legacy \/api/v2.5/\ routes.
- **Official SDK**: \@devkernelpulse/sdk@2.8.1\ (see \sdk/README.md\).
- **Sentinel SAST & Grammar**: Passive real-time grammar/code auditing in \DkpEditor.vue\ and \/api/tools/sentinel-scan\.
- **SaaS Shop & Mail Nexus**: Stripe checkout/webhooks, \dkp_live_...\ API keys, and SMTP/Resend Mail Nexus.

## Setup & Deploy
```bash
pnpm install
pnpm dev
pnpm run build
pnpm run build:sdk
```

<!-- DKP-NEXUS-V265 -->
## ⚡ DKP Nexus API Explorer (Kernel v2.8.0 Pure SQL Next)

Il **DKP Nexus API Explorer** (/tools/nexus-api-explorer) è il quarto pilastro SaaS di **DevKernelPulse**, affiancato a **Sentinel Scan**, **Proof-of-Code Vault SHA-256**, **OpenUI Studio** e **Mail Nexus**:

- **Sentinel Pre-Flight Guard:** Ispeziona ogni richiesta HTTP prima dell'invio bloccando vettori **SQL Injection**, **XSS**, **SSRF** verso reti interne/cloud metadata (169.254.169.254) e chiavi API esposte in query string.
- **Smart OpenAPI 3.1 Generator (BEMYAGENT.md):** Inferisce automaticamente schemi JSON, formati (uuid, date-time, uri) e specifiche OpenAPI 3.1 dalle risposte reali testate.
- **AI Auto-Healing Engine:** Analizza errori 400, 401, 404 e 422 confrontandoli con lo storico 200 OK (
exus_request_history) e propone patch JSON/URL applicabili con un click.
- **Encrypted Team Workspaces:** Sincronizza collection e variabili d'ambiente (dkp_live_...) cifrate lato client con **WebCrypto AES-GCM-256** su **Neon PostgreSQL** (europe-west4).

## Quickstart for Developers & Autonomous Agents

Inspect the autonomous agent governance contract, semantic knowledge graph, and public SHA-256 Vault ledger directly from your terminal (no API key required for public discovery endpoints):

```bash
# 1. Read the machine-readable governance contract for autonomous agents
curl -s https://devkernelpulse.org/BEMYAGENT.md

# 2. Fetch the structured semantic knowledge graph for LLMs and AI crawlers
curl -s https://devkernelpulse.org/ai-knowledge.json

# 3. Verify recent SHA-256 notarizations in the public Blockchain Vault Ledger
curl -s "https://devkernelpulse.org/api/vault/ledger?limit=5"
```
