# @devkernelpulse/sdk

[![npm version](https://img.shields.io/npm/v/@devkernelpulse/sdk?color=10b981)](https://www.npmjs.com/package/@devkernelpulse/sdk)
[![license](https://img.shields.io/badge/license-MIT-blue.svg)](https://www.npmjs.com/package/@devkernelpulse/sdk)

Official **MIT-licensed** JavaScript/TypeScript SDK for the **DevKernelPulse** security scanning API and Sentinel Network.

* **Docs:** [https://devkernelpulse.org/docs/sdk](https://devkernelpulse.org/docs/sdk)
* **Repository:** [https://github.com/alexdpl/devkernelpulse](https://github.com/alexdpl/devkernelpulse)
* **Issues & Integration Requests:** [https://github.com/alexdpl/devkernelpulse/issues](https://github.com/alexdpl/devkernelpulse/issues)
* **Latest release:** `2.8.1` (`User-Agent: DKP-SDK/2.8.1`)
* **Release history on npm:** `0.0.0-stage`, `1.0.0-beta`, `1.0.0`, `1.1.0`, `1.2.0`, `2.8.0`, `2.8.1`

---

## Installation

```bash
npm install @devkernelpulse/sdk
```

```bash
pnpm add @devkernelpulse/sdk
```

## Authentication

Generate a `dkp_live_...` API key from your DevKernelPulse account dashboard (key management uses `GET /api/user/keys`, `POST /api/user/keys/generate`, and `POST /api/user/keys/revoke`).

Store the key in an environment variable — never hardcode it or commit `.env`:

```bash
export DKP_LIVE_API_KEY="dkp_live_your_api_key_here"
```

## Quickstart

```ts
import { createDkpClient } from '@devkernelpulse/sdk'

const dkp = createDkpClient({
  apiKey: process.env.DKP_LIVE_API_KEY
})

// Sentinel namespace (dkp.sentinel) and helper exports (e.g. runSentinelScan, cronSweep)
// Refer to sdk/index.ts and https://devkernelpulse.org/docs/sdk for exact typed signatures.
```

> **Note:** Verify exact parameter types and method overloads directly against `sdk/index.ts` in this repository or the online SDK reference at [https://devkernelpulse.org/docs/sdk](https://devkernelpulse.org/docs/sdk).

## Deprecations & Migration

* **`submitSignal`:** Deprecated (`HTTP 410`). Migrate automated security workflows to the current Sentinel scanning APIs or the live MCP server tools (`sentinel_scan_code`, `sentinel_graphrag_audit`).
* **CLI & MCP Proxy:** For command-line automation and IDE agent connections, use the companion package [`@devkernelpulse/cli@2.8.1`](../cli/README.md).

## Rate Limits & Headers

API responses return standard quota and rate-limit headers:

* `X-RateLimit-Limit`
* `X-RateLimit-Remaining`
* `X-RateLimit-Reset`
* `X-RateLimit-Limit-Monthly`

Monthly quotas are enforced atomically and RPM limits fail closed on backend database errors (`HTTP 503`).

## License

MIT — see `sdk/package.json` for package metadata.

## Partnerships & Technical Questions

* **Founder profile:** [https://ai.lounge.ai/@alexdpl](https://ai.lounge.ai/@alexdpl)
* **Integration requests:** [GitHub Issues](https://github.com/alexdpl/devkernelpulse/issues)
* **Security:** `security@devkernelpulse.org`
