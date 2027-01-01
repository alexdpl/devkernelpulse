<div align="center">

# @devkernelpulse/sdk

**Official MIT-licensed JavaScript/TypeScript SDK for DevKernelPulse code security scanning, SHA-256 Vault notarization, blog publishing, AI chat, and OpenUI workflows.**

[![npm version](https://img.shields.io/npm/v/@devkernelpulse/sdk?color=10b981&label=%40devkernelpulse%2Fsdk)](https://www.npmjs.com/package/@devkernelpulse/sdk)
[![license](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)
[![CI Pipeline](https://github.com/alexdpl/devkernelpulse/actions/workflows/ci.yml/badge.svg)](https://github.com/alexdpl/devkernelpulse/actions/workflows/ci.yml)
[![CodeQL](https://github.com/alexdpl/devkernelpulse/actions/workflows/codeql.yml/badge.svg)](https://github.com/alexdpl/devkernelpulse/actions/workflows/codeql.yml)
[![Secret Scanning](https://github.com/alexdpl/devkernelpulse/actions/workflows/secret-scanning.yml/badge.svg)](https://github.com/alexdpl/devkernelpulse/actions/workflows/secret-scanning.yml)
[![MCP Dual-Era](https://img.shields.io/badge/MCP-2026--07--28%20%7C%202025--11--25-06b6d4.svg)](../docs/MCP-SERVER.md)

[SDK Docs](https://devkernelpulse.org/docs/sdk) · [Platform](https://devkernelpulse.org) · [MCP Spec](../docs/MCP-SERVER.md) · [CLI & Proxy](../cli/README.md) · [API Spec](../docs/API-SPEC.md) · [Issues](https://github.com/alexdpl/devkernelpulse/issues)

</div>

---

## Package Metadata

| Field | Value |
| :--- | :--- |
| **Package** | `@devkernelpulse/sdk` |
| **Version** | `2.8.2` |
| **License** | [`MIT`](./LICENSE) |
| **Default `User-Agent`** | `DKP-SDK/2.8.2` |
| **Default production URL** | `https://devkernelpulse.org` |
| **Default local URL** | `http://localhost:3000` (`environment: "local"`) |
| **Runtime transport** | Built-in `fetch` (Node.js 18+ / modern runtimes) |
| **Homepage** | [https://devkernelpulse.org/docs/sdk](https://devkernelpulse.org/docs/sdk) |
| **Release line** | `0.0.0-stage`, `1.0.0-beta`, `1.0.0`, `1.1.0`, `1.2.0`, `2.8.0`, `2.8.1`, `2.8.2` |

---

## Installation

```bash
npm install @devkernelpulse/sdk
```

```bash
pnpm add @devkernelpulse/sdk
```

```bash
yarn add @devkernelpulse/sdk
```

---

## Quickstart

```ts
import { createDkpClient } from '@devkernelpulse/sdk'

const dkp = createDkpClient({
  apiKey: process.env.DKP_LIVE_API_KEY,
  environment: 'production' // 'production' (default) | 'staging' | 'local'
})

// 1. Verify API key
const keyCheck = await dkp.verifyKey()
console.log(keyCheck.ok, keyCheck.status, keyCheck.data)

// 2. Run a deterministic Sentinel SAST scan (set useAi: true for AI-assisted scan)
const scan = await dkp.sentinel.scan({
  filename: 'handler.ts',
  language: 'typescript',
  code: 'export const ok = true',
  useAi: false,
  notarize: true
})

if (!scan.ok) {
  throw new Error(`Sentinel scan failed with HTTP ${scan.status}`)
}
console.log(scan.data)
```

You can also instantiate the class directly (`DkpClient` or alias `DKPClient`):

```ts
import { DkpClient } from '@devkernelpulse/sdk'

const dkp = new DkpClient({
  apiKey: process.env.DKP_LIVE_API_KEY,
  baseUrl: 'https://devkernelpulse.org'
})
```

---

## Exported Types & Factory Functions

```ts
export interface DkpClientOptions {
  apiKey?: string
  baseUrl?: string
  environment?: 'production' | 'staging' | 'local'
}

export interface DkpApiResponse<T = any> {
  ok: boolean
  status: number
  data: T
}

export interface DkpNotarizePayload {
  title: string
  content: string
  type?: 'news' | 'ask' | 'show' | 'jobs'
  url?: string
  language?: string
  notarize?: boolean
}

export class DkpClient { /* ... */ }
export const DKPClient = DkpClient
export function createDkpClient(options?: DkpClientOptions): DkpClient
```

### URL & Header Resolution

* **`baseUrl` resolution:** Strips trailing `/` characters. When `baseUrl` is omitted, `environment: "local"` selects `http://localhost:3000`; all other values (`"production"`, `"staging"`, or omitted) currently resolve to `https://devkernelpulse.org`.
* **Headers sent on every `request()`:**
  * `Accept: application/json`
  * `Content-Type: application/json`
  * `User-Agent: DKP-SDK/2.8.2`
  * When `apiKey` is non-empty (after `.trim()`): both `Authorization: Bearer <apiKey>` and `x-api-key: <apiKey>`
  * Caller-supplied `init.headers` override defaults.
* **Response parsing:** `request<T>()` never throws on non-2xx HTTP statuses; it returns `{ ok: res.ok, status: res.status, data }`. Non-JSON response bodies fall back to `{}`. Network-level `fetch` failures still reject the promise.

---

## API Reference

### `dkp.sentinel`

| Method | Signature | HTTP Route | Notes |
| :--- | :--- | :--- | :--- |
| `scan` | `({ code: string; language?: string; filename?: string; useAi?: boolean; notarize?: boolean }) => Promise<DkpApiResponse>` | `POST /api/tools/sentinel-scan` | Sends `useAi` strictly as `payload.useAi === true` (default `false`). Includes `notarize` only when boolean. |
| `cronSweep` | `(triggerSource?: string) => Promise<DkpApiResponse>` | `POST /api/sentinel/cron` | Delegates to `runSentinelScan(triggerSource)`. Default `triggerSource`: `"dkp-sdk-v2.8"`. |

### `dkp.vault`

| Method | Signature | HTTP Route | Notes |
| :--- | :--- | :--- | :--- |
| `notarize` | `({ title: string; content: string; language?: string }) => Promise<DkpApiResponse>` | `POST /api/user/vault` | Maps `content` -> `code`, defaults `language` to `"typescript"`, and sends `sastStatus: "PASSED"`. |
| `verify` | `(hashOrId: string) => Promise<DkpApiResponse>` | `GET /api/vault/verify?hash=...` | URL-encodes `hashOrId`. |
| `verifySafetyProof` | `(hash: string) => Promise<DkpApiResponse>` | `GET /api/vault/verify?hash=...` | Alias targeting the same verification route as `verify`. |
| `getLedger` | `(limit?: number) => Promise<DkpApiResponse>` | `GET /api/vault/ledger?limit=...` | Default `limit`: `20`. |

### `dkp.blog`

| Method | Signature | HTTP Route | Notes |
| :--- | :--- | :--- | :--- |
| `publish` | `({ title: string; content: string; category?: string; notarize?: boolean }) => Promise<DkpApiResponse>` | `POST /api/blog/publish` | Sends the payload object directly as JSON. |
| `getPost` | `(slug: string) => Promise<DkpApiResponse>` | `GET /api/blog/:slug` | URL-encodes `slug`. |

### `dkp.ai`

| Method | Signature | HTTP Route | Notes |
| :--- | :--- | :--- | :--- |
| `chat` | `({ model?: string; messages: Array<{ role: string; content: string }> }) => Promise<DkpApiResponse>` | `POST /api/ai/chat` | Default `model`: `"dkp-coder"`. |

### `dkp.openui`

| Method | Signature | HTTP Route | Notes |
| :--- | :--- | :--- | :--- |
| `generate` | `({ model?: string; prompt: string }) => Promise<DkpApiResponse>` | `POST /api/v1/openui/generate` | Sends the payload object directly as JSON. |
| `notarizeProof` | `({ title: string; code: string }) => Promise<DkpApiResponse>` | `POST /api/user/vault` | Delegates to `vault.notarize({ title, content: code })`. |
| `bemyAgentWorkspace` | `() => Promise<DkpApiResponse>` | `GET /api/v1/openui/workspace` | Fetches workspace data. |

### Top-Level Methods on `DkpClient`

| Method | Signature | HTTP Route | Notes |
| :--- | :--- | :--- | :--- |
| `request` | `<T = any>(path: string, init?: RequestInit) => Promise<DkpApiResponse<T>>` | `${baseUrl}${path}` | Low-level authenticated HTTP helper used by all namespaces. |
| `verifyKey` | `() => Promise<DkpApiResponse>` | `POST /api/tools/verify-key` | Sends `{ apiKey: this.apiKey }` in body alongside auth headers. |
| `runSentinelScan` | `(triggerSource?: string) => Promise<DkpApiResponse>` | `POST /api/sentinel/cron` | Default `triggerSource`: `"dkp-sdk-v2.8"`. |
| `submitSignal` | `(_payload: DkpNotarizePayload) => Promise<DkpApiResponse>` | *(None — local stub)* | **Deprecated.** Returns `{ ok: false, status: 410, data: { error: "Endpoint /api/pulse/submit dismesso: usa /blog o /nodes." } }` without issuing a network request. |

---

## More Examples

### Vault Notarization & Verification

```ts
const notarized = await dkp.vault.notarize({
  title: 'Auth Middleware Snapshot',
  language: 'typescript',
  content: 'export function verify() { return true }'
})

const hash = notarized.data?.hash
if (hash) {
  const proof = await dkp.vault.verify(hash)
  console.log('Verified proof:', proof.data)
}

const ledger = await dkp.vault.getLedger(10)
console.log('Recent ledger entries:', ledger.data)
```

### AI Chat & OpenUI

```ts
const reply = await dkp.ai.chat({
  model: 'dkp-coder',
  messages: [{ role: 'user', content: 'Review this SQL query for injection risks.' }]
})

const ui = await dkp.openui.generate({
  prompt: 'Security dashboard summary card showing scan status and SHA-256 hash'
})
```

### Custom Endpoint Call via `dkp.request`

```ts
const res = await dkp.request<{ status: string }>('/api/health', {
  method: 'GET',
  signal: AbortSignal.timeout(10000)
})
```

> **Tip:** `request()` forwards standard `RequestInit` options, so you can pass `signal: AbortSignal.timeout(ms)` for per-call request timeouts.

---

## Authentication & API Key Lifecycle

Generate and manage `dkp_live_...` keys from your DevKernelPulse dashboard (backed by `GET /api/user/keys`, `POST /api/user/keys/generate`, and `POST /api/user/keys/revoke`).

```bash
export DKP_LIVE_API_KEY="dkp_live_your_api_key_here"
```

```powershell
$env:DKP_LIVE_API_KEY = "dkp_live_your_api_key_here"
```

Never hardcode keys or commit `.env`. Revoked keys return `HTTP 401` immediately.

---

## Rate Limits, Quotas & Status Codes

Metered API responses include:

* `X-RateLimit-Limit`
* `X-RateLimit-Remaining`
* `X-RateLimit-Reset`
* `X-RateLimit-Limit-Monthly`

| Status | Meaning / Recommended Handling |
| :---: | :--- |
| `401` | Missing, invalid, or revoked API key — check `DKP_LIVE_API_KEY`. |
| `410` | Deprecated method (`submitSignal`) — migrate to `dkp.blog.publish`, `/nodes`, Sentinel APIs, or MCP. |
| `429` | RPM limit exceeded, monthly quota reached, or repeated invalid-key throttling — honor `X-RateLimit-Reset`. |
| `503` | Fail-closed limiter/database check unavailable — retry with bounded exponential backoff. |

Monthly quotas are enforced atomically server-side, and RPM checks fail closed (`HTTP 503`) on backend database errors.

---

## Choosing the Right Integration Surface

| Use Case | Recommended Tool | License / Protocol |
| :--- | :--- | :--- |
| **App, backend, or CI integration (JS/TS)** | `@devkernelpulse/sdk@2.8.2` | `MIT` · HTTPS REST |
| **Terminal scans & file notarization** | `@devkernelpulse/cli@2.8.2` (`dkp`) | `MIT` · CLI |
| **IDE / desktop AI coding agents (stdio)** | `@devkernelpulse/cli@2.8.2` (`dkp-mcp`) | `MIT` · Hardened NDJSON stdio proxy |
| **Remote AI agents & orchestrators** | `POST https://devkernelpulse.org/api/mcp` | JSON-RPC 2.0 (`2026-07-28` & `2025-11-25`) |

See [`../docs/MCP-SERVER.md`](../docs/MCP-SERVER.md) for the live MCP tools (`sentinel_scan_code`, `sentinel_graphrag_audit`) and [`../cli/README.md`](../cli/README.md) for `dkp` / `dkp-mcp`.

---

## Security & Operational Posture

The monorepo hosting `@devkernelpulse/sdk` runs automated checks on `main` (`.github/workflows/ci.yml`, `codeql.yml`, `secret-scanning.yml`, `npm-audit.yml`, plus Dependabot).

For private vulnerability disclosure, see [`../SECURITY.md`](../SECURITY.md) or email **`security@devkernelpulse.org`**.

---

## Support, Partnerships & Investor Inquiries

* **Founder profile:** [https://ai.lounge.ai/@alexdpl](https://ai.lounge.ai/@alexdpl)
* **SDK / MCP integration & pilot requests:** [Open an SDK/Partnership Issue](https://github.com/alexdpl/devkernelpulse/issues/new?template=sdk_integration.yml)
* **Bug reports & features:** [GitHub Issues](https://github.com/alexdpl/devkernelpulse/issues)
* **Security:** `security@devkernelpulse.org`

---

## License

`@devkernelpulse/sdk` is licensed under the **MIT License** — see [`./LICENSE`](./LICENSE) and `sdk/package.json`.  
Core DevKernelPulse platform components follow the root [`LICENSE`](../LICENSE) file (Proprietary — All Rights Reserved).
