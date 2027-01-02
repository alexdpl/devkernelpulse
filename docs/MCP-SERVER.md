# DevKernelPulse MCP Server Specification

Live production endpoint for the Model Context Protocol (MCP) over JSON-RPC 2.0.

* **Endpoint:** `POST https://devkernelpulse.org/api/mcp`
* **Feature flag:** `DKP_MCP_ENABLED=true` *(default `false` in code; enabled in production)*
* **Companion stdio proxy:** `dkp-mcp` from [`@devkernelpulse/cli@2.8.2`](../cli/README.md) (`MIT`)
* **Source of truth:** `server/api/mcp.post.ts`

---

## Dual-Era Protocol Support

The server supports both modern and legacy MCP clients:

| Era | Version(s) | Handshake / Routing |
| :--- | :--- | :--- |
| **Modern (Streamable HTTP)** | `2026-07-28` | Uses `server/discover` and headers `MCP-Protocol-Version`, `Mcp-Method`, `Mcp-Name`. Rejects legacy `initialize` (`400` / `-32601`). |
| **Legacy** | `2025-11-25` *(also lists `2025-06-18`, `2025-03-26`, `2024-11-05`)* | Supports standard `initialize` handshake (`200`). |

---

## Authentication & Required Headers

* `Authorization: Bearer dkp_live_...` *(required; missing or revoked key returns `401`)*
* `Content-Type: application/json` *(required; other types return `415`)*
* `Origin` *(if present, must match the server allowlist; unauthorized origins return `403`)*
* **Modern era (`2026-07-28`) headers:**
  * `MCP-Protocol-Version: 2026-07-28`
  * `Mcp-Method: <json-rpc-method>` *(missing returns `400` / `-32600`)*
  * `Mcp-Name: <tool-name>` *(for tool calls; mismatch returns `400` / `-32600`)*

---

## Available Tools

### 1. `sentinel_scan_code`
* **Mode:** Read-only SAST code scan with SHA-256 verification evidence.
* **AI mode:** `useAi=false` executes deterministic static analysis without external AI egress. Setting `useAi=true` sends up to **6,000 characters** to OpenRouter.
* **Validation:** Strict schema (`.strict()`); unexpected extra properties are rejected with JSON-RPC `-32602`.

### 2. `sentinel_graphrag_audit`
* **Mode:** Read-only GraphRAG audit over the public corpus `dkp_public`.
* **Side effects:** Zero Vault writes; non-cached executions record one telemetry row in `dkp_graph_runs`.
* **Caching:** Cache hits report `telemetryRecorded: false`.
* **Validation:** Strict bounds (e.g., invalid `topK=999` returns JSON-RPC `-32602`).

---

## Rate Limits, Quotas & Billing Safety

Responses include:

* `X-RateLimit-Limit`
* `X-RateLimit-Remaining`
* `X-RateLimit-Reset`
* `X-RateLimit-Limit-Monthly` *(set to `Unlimited` for `ADMIN` keys on valid `tools/call`)*
* `X-RateLimit-Remaining-Monthly` *(emitted on valid `tools/call`)*
* `X-RateLimit-Tier` *(emitted on valid `tools/call`)*

Guarantees enforced in production:

* **Auth-failure guard:** Repeated invalid API key attempts are throttled (`429`).
* **Fail-closed RPM:** If the rate-limit database check fails, the endpoint returns `503` instead of allowing unthrottled traffic.
* **Atomic monthly quota:** Enforced atomically against `api_keys` (`status = 'ACTIVE'`) and `dkp_api_keys` (`is_active = TRUE`).
* **Validation errors are free:** Requests rejected with `-32602` (invalid params/extra properties) do **not** consume monthly quota.

---

## HTTP & JSON-RPC Status Matrix

| Condition | HTTP | JSON-RPC Error |
| :--- | :---: | :---: |
| Feature flag `DKP_MCP_ENABLED` not `true` | `404` | — |
| Unauthorized `Origin` header | `403` | — |
| `Content-Type` is not `application/json` | `415` | — |
| Missing, invalid, or revoked Bearer key | `401` | — |
| Repeated invalid key attempts / RPM exceeded / Monthly quota exceeded | `429` | — |
| Database / limiter / quota check unavailable | `503` | — |
| JSON-RPC notification (no `id`) | `202` | Empty body |
| Unsupported MCP protocol version | `400` | `-32002` |
| Missing `Mcp-Method` or mismatched `Mcp-Name` (`2026-07-28`) | `400` | `-32600` |
| Legacy `initialize` sent under `2026-07-28` | `400` | `-32601` |
| Schema validation error (`.strict()`, bounds check) | `200` | `-32602` |
| Malformed JSON parse error | `400` | `-32700` |

---

## Example Requests

### Modern Discovery (`2026-07-28`)

```bash
curl -sS -X POST https://devkernelpulse.org/api/mcp \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $DKP_API_KEY" \
  -H "MCP-Protocol-Version: 2026-07-28" \
  -H "Mcp-Method: server/discover" \
  -d '{"jsonrpc":"2.0","id":1,"method":"server/discover","params":{}}'
```

### List Tools (`2026-07-28`)

```bash
curl -sS -X POST https://devkernelpulse.org/api/mcp \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $DKP_API_KEY" \
  -H "MCP-Protocol-Version: 2026-07-28" \
  -H "Mcp-Method: tools/list" \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}'
```

### Legacy Handshake (`2025-11-25`)

```bash
curl -sS -X POST https://devkernelpulse.org/api/mcp \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $DKP_API_KEY" \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-11-25","capabilities":{},"clientInfo":{"name":"custom-client","version":"1.0.0"}}}'
```

---

## Connecting via `dkp-mcp` (Recommended for Local/IDE Clients)

For clients that speak MCP over stdio rather than HTTP, install or invoke `@devkernelpulse/cli@2.8.2` (`MIT`):

```bash
export DKP_API_KEY="dkp_live_your_api_key_here"
npx --yes --package=@devkernelpulse/cli@2.8.2 dkp-mcp
```

See [`../cli/README.md`](../cli/README.md) for JSON configuration and guardrail env vars.
