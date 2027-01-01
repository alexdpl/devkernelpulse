# DevKernelPulse CLI, SDK & MCP Guide (v2.8.2)

Unified guide for integrating DevKernelPulse across TypeScript/Node services, terminal workflows, CI/CD, and MCP-compatible AI agents.

* **Published SDK:** `@devkernelpulse/sdk@2.8.2` (`MIT`) — [npm](https://www.npmjs.com/package/@devkernelpulse/sdk) · [docs](https://devkernelpulse.org/docs/sdk)
* **Published CLI & MCP proxy:** `@devkernelpulse/cli@2.8.2` (`MIT`, `node >= 18.0.0`) — [npm](https://www.npmjs.com/package/@devkernelpulse/cli)
* **Live MCP endpoint:** `POST https://devkernelpulse.org/api/mcp`
* **Architecture reference:** [`docs/IP_DEFENSE_AND_ARCHITECTURE_V2.8.md`](IP_DEFENSE_AND_ARCHITECTURE_V2.8.md)

---

## 1. CLI (`@devkernelpulse/cli@2.8.2` — MIT)

Use either `npx` or a global install:

```bash
# Quick check via npx
npx --yes --package=@devkernelpulse/cli@2.8.2 dkp help

# Global install
npm install -g @devkernelpulse/cli
dkp <status | scan | notarize <file> [--publish]>
```

From inside this monorepo, `pnpm dkp` invokes `cli/dkp.mjs` directly during local development.

Environment variables (`dkp`):

* `DKP_API_KEY` / `DKP_LIVE_API_KEY`
* `DKP_BASE_URL`
* `DKP_ALLOW_LOCALHOST`
* `DKP_ALLOW_CUSTOM_HOST`
* `DKP_TIMEOUT_MS`

Full details and security guardrails: [`cli/README.md`](../cli/README.md).

---

## 2. Hardened MCP Stdio Proxy (`dkp-mcp`)

Included in `@devkernelpulse/cli@2.8.2` (`MIT`):

```bash
export DKP_API_KEY="dkp_live_your_api_key_here"
dkp-mcp
```

Environment variables (`dkp-mcp`):

* `DKP_API_KEY` *(required)*
* `DKP_MCP_URL` *(default: `https://devkernelpulse.org/api/mcp`)*
* `DKP_MCP_ALLOW_LOCALHOST`
* `DKP_MCP_ALLOW_CUSTOM_HOST`
* `DKP_MCP_TIMEOUT_MS`

The proxy bridges stdio NDJSON clients to the live dual-era MCP server (`2026-07-28` and `2025-11-25`) exposing:

* `sentinel_scan_code` (read-only SAST, SHA-256 evidence; `useAi=true` sends up to 6,000 chars to OpenRouter)
* `sentinel_graphrag_audit` (read-only on `dkp_public` corpus, zero Vault writes)

Full server contract: [`docs/MCP-SERVER.md`](MCP-SERVER.md).

---

## 3. SDK (`@devkernelpulse/sdk@2.8.2` — MIT)

```bash
npm install @devkernelpulse/sdk
```

```ts
import { createDkpClient } from '@devkernelpulse/sdk'

const dkp = createDkpClient({
  apiKey: process.env.DKP_LIVE_API_KEY
})

const res = await dkp.sentinel.scan({
  filename: 'handler.ts',
  language: 'typescript',
  code: 'export const ok = true',
  useAi: false
})
```

* Sends `User-Agent: DKP-SDK/2.8.2`, `Authorization: Bearer <apiKey>`, and `x-api-key: <apiKey>`.
* Namespaces: `sentinel` (`scan`, `cronSweep`), `vault` (`notarize`, `verify`, `verifySafetyProof`, `getLedger`), `blog` (`publish`, `getPost`), `ai` (`chat`), and `openui` (`generate`, `notarizeProof`, `bemyAgentWorkspace`).
* Top-level helpers: `request`, `verifyKey`, `runSentinelScan`, and deprecated `submitSignal` (local stub returning `410`).

Full typed API Reference: [`sdk/README.md`](../sdk/README.md).

---

## 4. API Key Lifecycle

Create and revoke `dkp_live_...` keys through the authenticated dashboard routes:

* `GET /api/user/keys` — List keys
* `POST /api/user/keys/generate` — Generate key (`{ name, role }`, returns `keyData` + one-time `rawApiKey`)
* `POST /api/user/keys/revoke` — Revoke key (`{ id }`)

Legacy `DELETE /api/user/keys` calls were removed and fixed in `3e36ae9`.
