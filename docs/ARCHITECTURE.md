# DevKernelPulse Architecture (v2.8.2)

High-level technical architecture and licensing boundary of the DevKernelPulse ecosystem (`alexdpl/devkernelpulse`).

---

## Runtime Stack & Licensing Boundary

* **Application & API (Proprietary Core — [`LICENSE`](../LICENSE)):** Nuxt 4 + Nitro server (Node.js runtime)
* **Database:** Neon PostgreSQL (`@neondatabase/serverless`, Drizzle schema + Pure SQL queries)
* **Deployment:** Google Cloud Run (`europe-west4`, service `devkernelpulse`, production URL `https://devkernelpulse.org`)
* **Container:** Multi-stage Docker build serving `node .output/server/index.mjs` on port `8080`
* **Client Packages (`MIT`):** `@devkernelpulse/sdk@2.8.2` ([`sdk/LICENSE`](../sdk/LICENSE)) and `@devkernelpulse/cli@2.8.2` ([`cli/LICENSE`](../cli/LICENSE))
* **AI Provider (optional AI scan & i18n):** OpenRouter (invoked in `sentinel_scan_code` only when `useAi=true`, capped at 6,000 chars; also used for i18n auto-translation with reasoning disabled and chunk caching)

---

## Core Subsystems

### 1. API Gateway & Key Verification
* `server/middleware/apiGateway.ts` and `server/middleware/rateLimit.ts` enforce authentication, atomic monthly quotas, and fail-closed RPM checks.
* `server/utils/verifyDkpApiKey.ts` validates keys against both `api_keys` (`status = 'ACTIVE'`) and `dkp_api_keys` (`is_active = TRUE`).
* Invalid key bursts trigger auth-failure throttling (`HTTP 429`).

### 2. Dual-Era MCP Server (`server/api/mcp.post.ts`)
* Feature-flagged via `DKP_MCP_ENABLED=true` (enabled in production).
* Supports modern Streamable HTTP MCP (`2026-07-28`, `server/discover`, `MCP-Protocol-Version`, `Mcp-Method`, `Mcp-Name`) alongside legacy `2025-11-25` (`initialize` handshake).
* Exposes two read-only tools:
  * `sentinel_scan_code` — Deterministic SAST rules (or optional AI-assisted scan via OpenRouter up to 6,000 chars) returning SHA-256 verification evidence.
  * `sentinel_graphrag_audit` — Read-only GraphRAG lookup over the `dkp_public` corpus with zero Vault writes and cache-hit tracking (`telemetryRecorded: false`).

### 3. Developer Packages (`MIT`)
* **`@devkernelpulse/sdk@2.8.2` (`MIT`):** Programmatic client (`createDkpClient`, `User-Agent: DKP-SDK/2.8.2`) with `sentinel`, `vault`, `blog`, `ai`, and `openui` namespaces.
* **`@devkernelpulse/cli@2.8.2` (`MIT`):** `dkp` CLI (`status`, `scan`, `notarize`) and `dkp-mcp` hardened stdio NDJSON proxy (`node >= 18.0.0`).

### 4. Multi-Language SEO & Discovery
* Localized phase 2B routes with `hreflang` SEO, sitemap `xhtml` alternates, publisher/thread auto-translation hooks with stale invalidation, chunk caching, and `/admin/translator`.
* Unified discovery assets (`/llms.txt`, `/llms-full.txt`).

### 5. Security & CI/CD Pipeline
All active on `main` via GitHub Actions:
* `.github/workflows/ci.yml` — DKP CI Pipeline
* `.github/workflows/codeql.yml` — DKP CodeQL Security Analysis
* `.github/workflows/secret-scanning.yml` — DKP Secret Scanning (Gitleaks)
* `.github/workflows/npm-audit.yml` — DKP Dependency Security Audit
* `.github/workflows/deploy.yml` — Deploy to Google Cloud Run (`europe-west4`)
* `.github/workflows/sentinel-cron.yml` — DKP Sentinel Sweep & Mail Report
* Dependabot updates (native GitHub workflow)

> **Operational note:** Keep only a single automated deployment path active to Cloud Run (`.github/workflows/deploy.yml`) so parallel triggers do not collide on Cloud Run optimistic locking revisions.

---

## Deeper Architecture References

* [`docs/IP_DEFENSE_AND_ARCHITECTURE_V2.8.md`](IP_DEFENSE_AND_ARCHITECTURE_V2.8.md)
* [`docs/STANDARDS_v2.8.0.md`](STANDARDS_v2.8.0.md)
* [`docs/MCP-SERVER.md`](MCP-SERVER.md)
* [`docs/SENTINEL_AND_MAIL_NEXUS_V2.7.md`](SENTINEL_AND_MAIL_NEXUS_V2.7.md) *(v2.7 historical context)*
