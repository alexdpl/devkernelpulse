# DevKernelPulse API Specification (v2.8.2)

Overview of authentication, key management, rate limiting, and MCP endpoints for the DevKernelPulse production API (`https://devkernelpulse.org`).

* **Core platform release:** `v2.8.0-PURE-SQL-NEXT`
* **SDK & CLI release:** `2.8.2`
* **Live MCP specification:** [`docs/MCP-SERVER.md`](MCP-SERVER.md)

---

## Authentication

Pass your API key on protected API and MCP endpoints using the Bearer scheme:

```http
Authorization: Bearer dkp_live_your_api_key_here
```

Keys are checked against:

* `api_keys` (user dashboard keys; `status = 'ACTIVE'`)
* `dkp_api_keys` (gateway keys; `is_active = TRUE`)

Revoked or inactive keys are rejected immediately with `HTTP 401`.

---

## Rate Limits & Monthly Quotas

Every metered response sets:

| Header | Description |
| :--- | :--- |
| `X-RateLimit-Limit` | Per-minute limit for the key/tier |
| `X-RateLimit-Remaining` | Remaining requests in the current window |
| `X-RateLimit-Reset` | Window reset timestamp |
| `X-RateLimit-Limit-Monthly` | Monthly request quota ceiling |
| `X-RateLimit-Remaining-Monthly` | Remaining monthly quota (emitted on valid MCP `tools/call`) |
| `X-RateLimit-Tier` | Key tier label (emitted on valid MCP `tools/call`) |

Enforcement semantics:

* **Atomic monthly quota updates** prevent race conditions under concurrent requests.
* **Fail-closed RPM limiting** returns `HTTP 503` if the backing database check fails.
* **Auth-failure throttling** returns `HTTP 429` after repeated invalid API key attempts.
* **MCP parameter validation errors (`-32602`)** do not consume monthly quota.

> **Note:** Check exact per-tier free/pro monthly quota thresholds directly in your account dashboard and keep them synchronized with the repository About metadata before publishing external pricing tables.

---

## User API Key Management Endpoints

Authenticated session routes used by the dashboard (`app/pages/user/dashboard.vue`, `app/pages/api-console.vue`, `app/components/user/UserApiConsole.vue`, `app/composables/useApiKeys.ts`):

| Method | Path | Body / Query | Response / Notes |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/user/keys` | Authenticated session | Lists user API keys (`data`) |
| `POST` | `/api/user/keys/generate` | `{ "name": "...", "role": "FREE" }` | Returns `success`, `keyData`, and one-time `rawApiKey` |
| `POST` | `/api/user/keys/revoke` | `{ "id": <keyId> }` | Sets `status = 'REVOKED'` |

*(Note: older `DELETE /api/user/keys` and `DELETE /api/user/keys/:id` routes do not exist; always use `POST /api/user/keys/revoke`.)*

---

## Model Context Protocol Endpoint

* **`POST /api/mcp`** — Dual-era JSON-RPC 2.0 endpoint (`2026-07-28` and `2025-11-25`) guarded by `DKP_MCP_ENABLED=true`.
* Tools exposed: `sentinel_scan_code`, `sentinel_graphrag_audit`.
* Full contract, headers, error codes, and curl examples: [`docs/MCP-SERVER.md`](MCP-SERVER.md).

---

## Deprecated Endpoints

* `submitSignal` — Returns `HTTP 410` (deprecated). Replace with the current Sentinel scan endpoints, `@devkernelpulse/sdk@2.8.2`, or `/api/mcp`.

---

## Related Documentation

* [`docs/CLI_AND_SDK_V2.8.md`](CLI_AND_SDK_V2.8.md)
* [`docs/ARCHITECTURE.md`](ARCHITECTURE.md)
* [`sdk/README.md`](../sdk/README.md)
* [`cli/README.md`](../cli/README.md)
