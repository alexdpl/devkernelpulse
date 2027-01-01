<div align="center">
  <img src="docs/assets/devkernelpulse-cover-v2.8.1.png" alt="DevKernelPulse v2.8.1 — SDK, CLI, and MCP Server" width="100%" />
</div>

# DevKernelPulse

**API-first code security scanning, SHA-256 verification, and dual-era Model Context Protocol (MCP) infrastructure — engineered for developers, CI/CD pipelines, and AI agents.**

[![CI Pipeline](https://github.com/alexdpl/devkernelpulse/actions/workflows/ci.yml/badge.svg)](https://github.com/alexdpl/devkernelpulse/actions/workflows/ci.yml)
[![CodeQL](https://github.com/alexdpl/devkernelpulse/actions/workflows/codeql.yml/badge.svg)](https://github.com/alexdpl/devkernelpulse/actions/workflows/codeql.yml)
[![Secret Scanning](https://github.com/alexdpl/devkernelpulse/actions/workflows/secret-scanning.yml/badge.svg)](https://github.com/alexdpl/devkernelpulse/actions/workflows/secret-scanning.yml)
[![Dependency Audit](https://github.com/alexdpl/devkernelpulse/actions/workflows/npm-audit.yml/badge.svg)](https://github.com/alexdpl/devkernelpulse/actions/workflows/npm-audit.yml)
[![Deploy Cloud Run](https://github.com/alexdpl/devkernelpulse/actions/workflows/deploy.yml/badge.svg)](https://github.com/alexdpl/devkernelpulse/actions/workflows/deploy.yml)
[![@devkernelpulse/sdk](https://img.shields.io/npm/v/@devkernelpulse/sdk?label=%40devkernelpulse%2Fsdk&color=10b981)](https://www.npmjs.com/package/@devkernelpulse/sdk)
[![@devkernelpulse/cli](https://img.shields.io/npm/v/@devkernelpulse/cli?label=%40devkernelpulse%2Fcli&color=06b6d4)](https://www.npmjs.com/package/@devkernelpulse/cli)
[![SDK License: MIT](https://img.shields.io/badge/SDK%20license-MIT-blue.svg)](https://www.npmjs.com/package/@devkernelpulse/sdk)
[![MCP 2026-07-28](https://img.shields.io/badge/MCP-2026--07--28%20%7C%202025--11--25-06b6d4.svg)](docs/MCP-SERVER.md)

[Website](https://devkernelpulse.org) · [SDK Docs](https://devkernelpulse.org/docs/sdk) · [MCP Docs](docs/MCP-SERVER.md) · [CLI Docs](cli/README.md) · [API Spec](docs/API-SPEC.md) · [Founder on AI Lounge](https://ai.lounge.ai/@alexdpl)

---

## Ecosystem Overview

DevKernelPulse ships a live production platform alongside published TypeScript/JavaScript developer packages and a hardened MCP endpoint:

| Component | Package / Endpoint | Current Version | License | Role |
| :--- | :--- | :--- | :--- | :--- |
| **SDK** | [`@devkernelpulse/sdk`](https://www.npmjs.com/package/@devkernelpulse/sdk) | `2.8.1` | `MIT` | Programmatic client for Sentinel security scanning and platform automation |
| **CLI & MCP Proxy** | [`@devkernelpulse/cli`](https://www.npmjs.com/package/@devkernelpulse/cli) | `2.8.1` | `UNLICENSED` | `dkp` CLI (`status`, `scan`, `notarize`) and `dkp-mcp` hardened stdio NDJSON proxy |
| **MCP Server** | `POST https://devkernelpulse.org/api/mcp` | Dual-era live | Service | JSON-RPC 2.0 endpoint supporting `2026-07-28` and legacy `2025-11-25` clients |
| **Core Platform** | [`devkernelpulse`](https://devkernelpulse.org) | `2.8.0-PURE-SQL-NEXT` | See repo notice | Nuxt 4 + Nitro + Neon PostgreSQL (Pure SQL) deployed on Google Cloud Run (`europe-west4`) |

> **Version note:** The core platform repo tracks `2.8.0-PURE-SQL-NEXT` (`HEAD 3e36ae9`), while the published npm packages `@devkernelpulse/sdk` and `@devkernelpulse/cli` are on `2.8.1`.

---

## Why DevKernelPulse

* **Agent-native security tooling:** Expose read-only static analysis (`sentinel_scan_code`) and public-corpus GraphRAG audits (`sentinel_graphrag_audit`) directly to AI coding assistants via Streamable HTTP MCP or the hardened `dkp-mcp` stdio proxy.
* **Production-grade API controls:** Atomic monthly quota enforcement, fail-closed RPM rate limiting, auth-failure throttling, strict JSON-RPC parameter validation (`.strict()` — invalid `-32602` calls do not burn monthly quota), and instant key revocation via `POST /api/user/keys/revoke`.
* **Cryptographic evidence & zero-write audits:** `sentinel_scan_code` emits SHA-256 verification evidence; `sentinel_graphrag_audit` runs read-only against the `dkp_public` corpus with zero Vault writes and cache-aware telemetry (`telemetryRecorded: false` on cache hits).
* **Hardened CLI defaults:** Both `dkp` and `dkp-mcp` reject insecure HTTP/unapproved custom hosts, block unexpected redirects, validate dotenv loading, and preserve strict NDJSON framing on stdio.
* **Multi-layer automated security:** CI, CodeQL static analysis, Gitleaks secret scanning, `npm-audit`, Dependabot updates, and Cloud Run deployment workflows are active on `main`.

---

## Quickstart

### 1. SDK (`@devkernelpulse/sdk@2.8.1` — MIT)

```bash
npm install @devkernelpulse/sdk
```

```ts
import { createDkpClient } from '@devkernelpulse/sdk'

const dkp = createDkpClient({
  apiKey: process.env.DKP_LIVE_API_KEY
})

// Inspect full method signatures in sdk/index.ts or https://devkernelpulse.org/docs/sdk
```

See [`sdk/README.md`](sdk/README.md) and [`https://devkernelpulse.org/docs/sdk`](https://devkernelpulse.org/docs/sdk) for complete integration notes.

### 2. CLI & MCP Stdio Proxy (`@devkernelpulse/cli@2.8.1`)

Requires **Node.js >= 18.0.0** and an API key (`dkp_live_...`) generated from your DevKernelPulse dashboard.

```bash
# Run without global install
npx --yes --package=@devkernelpulse/cli@2.8.1 dkp help

# Or install globally
npm install -g @devkernelpulse/cli
dkp status
dkp scan
dkp notarize path/to/file
```

Start the hardened stdio MCP proxy for desktop/IDE AI clients:

```bash
export DKP_API_KEY="dkp_live_your_api_key_here"
dkp-mcp
```

See [`cli/README.md`](cli/README.md) for all environment variables, security guardrails, and IDE client JSON configuration.

### 3. Direct MCP HTTP Endpoint (Dual-Era)

`POST https://devkernelpulse.org/api/mcp` accepts `Authorization: Bearer dkp_live_...` and `Content-Type: application/json`:

```bash
curl -sS -X POST https://devkernelpulse.org/api/mcp \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $DKP_API_KEY" \
  -H "MCP-Protocol-Version: 2026-07-28" \
  -H "Mcp-Method: server/discover" \
  -d '{"jsonrpc":"2.0","id":1,"method":"server/discover","params":{}}'
```

Full protocol specification, status codes, headers, and tool schemas: [`docs/MCP-SERVER.md`](docs/MCP-SERVER.md).

---

## Architecture at a Glance

```text
  Developers / CI              AI Coding Agents / IDEs
        │                                 │
        ▼                                 ▼
  @devkernelpulse/sdk (MIT)      @devkernelpulse/cli (dkp-mcp)
  @devkernelpulse/cli (dkp)      or direct Streamable HTTP MCP
        │                                 │
        └──────────────┬──────────────────┘
                       ▼
        https://devkernelpulse.org (Cloud Run · europe-west4)
        ┌───────────────────────────────────────────────────┐
        │  Nuxt 4 + Nitro Server                            │
        │  • API Gateway & Auth Guard (api_keys/dkp_api_keys)│
        │  • Atomic Monthly Quota & Fail-Closed RPM Limiter │
        │  • /api/mcp (2026-07-28 & 2025-11-25 JSON-RPC)    │
        │  • Sentinel Scan Core (SHA-256 + opt. OpenRouter) │
        │  • GraphRAG Audit (read-only dkp_public corpus)   │
        │  • i18n auto-translation & hreflang SEO routes    │
        └──────────────────────┬────────────────────────────┘
                               ▼
              Neon PostgreSQL (Pure SQL / Drizzle)
```

Read the full breakdown in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

---

## Security & Operational Posture

Active automated workflows on `main` (all passing on `3e36ae9`):

| Workflow | File | Purpose |
| :--- | :--- | :--- |
| **DKP CI Pipeline** | `.github/workflows/ci.yml` | Build and automated verification |
| **DKP CodeQL Security Analysis** | `.github/workflows/codeql.yml` | Static application security testing (SAST) |
| **DKP Secret Scanning (Gitleaks)** | `.github/workflows/secret-scanning.yml` | Secret leak prevention |
| **DKP Dependency Security Audit** | `.github/workflows/npm-audit.yml` | Production dependency advisory checks |
| **Deploy to Google Cloud Run** | `.github/workflows/deploy.yml` | Automated production rollout (`europe-west4`) |
| **DKP Sentinel Sweep & Mail Report** | `.github/workflows/sentinel-cron.yml` | Scheduled Sentinel sweep & reporting |
| **Dependabot Updates** | GitHub native | Automated dependency PRs |

For vulnerability disclosures, see [`SECURITY.md`](SECURITY.md) (`security@devkernelpulse.org`).

---

## Documentation Map

* **Packages:** [`sdk/README.md`](sdk/README.md) · [`cli/README.md`](cli/README.md)
* **Guides & Specs:** [`docs/MCP-SERVER.md`](docs/MCP-SERVER.md) · [`docs/CLI_AND_SDK_V2.8.md`](docs/CLI_AND_SDK_V2.8.md) · [`docs/API-SPEC.md`](docs/API-SPEC.md) · [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
* **Operations & Quality:** [`docs/TESTING.md`](docs/TESTING.md) · [`docs/UPGRADE.md`](docs/UPGRADE.md) · [`.env.example`](.env.example)
* **Governance:** [`CONTRIBUTING.md`](CONTRIBUTING.md) · [`SECURITY.md`](SECURITY.md) · [`docs/CODE_OF_CONDUCT.md`](docs/CODE_OF_CONDUCT.md)
* **Architecture & Standards (v2.8):** [`docs/IP_DEFENSE_AND_ARCHITECTURE_V2.8.md`](docs/IP_DEFENSE_AND_ARCHITECTURE_V2.8.md) · [`docs/STANDARDS_v2.8.0.md`](docs/STANDARDS_v2.8.0.md)
* **Historical (v2.7):** [`docs/SENTINEL_AND_MAIL_NEXUS_V2.7.md`](docs/SENTINEL_AND_MAIL_NEXUS_V2.7.md) · [`docs/IP_DEFENSE_AND_ARCHITECTURE_V2.7.md`](docs/IP_DEFENSE_AND_ARCHITECTURE_V2.7.md) · [`docs/STANDARDS_v2.7.0.md`](docs/STANDARDS_v2.7.0.md)

---

## Founder, Partnerships & Investor Inquiries

Built by **alexdpl** (Lead Engineer Architect) — building the DevKernelPulse ecosystem with Nuxt, Pure SQL, and agent-ready security APIs.

* **Platform:** [https://devkernelpulse.org](https://devkernelpulse.org)
* **AI Lounge Profile:** [https://ai.lounge.ai/@alexdpl](https://ai.lounge.ai/@alexdpl)
* **SDK Integration & Partnerships:** [Open an SDK integration issue](https://github.com/alexdpl/devkernelpulse/issues/new?template=sdk_integration.yml) or reach out via AI Lounge
* **Security:** `security@devkernelpulse.org`

---

## Licensing

* **`@devkernelpulse/sdk`:** Licensed under **MIT** (see `sdk/package.json`).
* **`@devkernelpulse/cli`:** Currently marked `UNLICENSED` in `cli/package.json`.
* **Core platform (`devkernelpulse`):** Check the repository root licensing terms before redistribution.
