# Testing & Verification Guide (v2.8.2)

Verification suite covering the DevKernelPulse core platform (`v2.8.0-PURE-SQL-NEXT`), CLI/stdio proxy (`@devkernelpulse/cli@2.8.2`), SDK (`@devkernelpulse/sdk@2.8.2`), and dual-era MCP server (`/api/mcp`).

---

## 1. Automated Unit & Contract Tests

* `tests/unit/mcp-contract.spec.ts` — Verifies the dual-era MCP contract, strict schema validation, headers, and error codes.
* CI verification runs automatically via `.github/workflows/ci.yml`, alongside CodeQL (`codeql.yml`), Gitleaks (`secret-scanning.yml`), and dependency audits (`npm-audit.yml`).

---

## 2. MCP & CLI End-to-End Smoke Suite

When running the local smoke harness (`mcp-smoke.mjs` against staging/local or production), it validates three layers:

1. **CLI Guardrails (offline)**
   * `dkp-mcp` refuses to start without `DKP_API_KEY`
   * `dkp-mcp` and `dkp` refuse insecure external HTTP hosts (e.g., `http://evil.example`)
   * `dkp-mcp` and `dkp` refuse unauthorized custom HTTPS hosts without explicit opt-in
2. **HTTP Dual-Era Contract (`/api/mcp`)**
   * `2026-07-28` `server/discover` and `tools/list` (both `sentinel_scan_code` and `sentinel_graphrag_audit`)
   * Missing or revoked `Authorization` header returns `401`
   * Unauthorized `Origin` returns `403`; wrong `Content-Type` returns `415`
   * Unsupported protocol version returns `400` / `-32002`
   * Missing `Mcp-Method` or mismatched `Mcp-Name` returns `400` / `-32600`
   * Legacy `initialize` rejected under `2026-07-28` (`400` / `-32601`), accepted under `2025-11-25` (`200`)
   * Notification without `id` returns `202` with empty body
   * `sentinel_scan_code` (`useAi=false`) returns read-only SHA-256 evidence
   * `.strict()` rejects extra properties and invalid `topK=999` with `-32602` **without consuming monthly quota**
   * `sentinel_graphrag_audit` reads `dkp_public` with zero Vault writes and sets `telemetryRecorded=false` on cache hit
3. **Stdio Proxy (`cli/dkp-mcp.mjs`)**
   * Exits cleanly (`exit code 0`), keeps notifications silent, preserves exact NDJSON framing/order across modern and legacy eras, and returns `-32700` on malformed JSON.

---

## 3. Running Production Verification Safely

```powershell
# Remove localhost/custom-host overrides when targeting production
Remove-Item Env:DKP_MCP_ALLOW_LOCALHOST, Env:DKP_MCP_ALLOW_CUSTOM_HOST -ErrorAction SilentlyContinue
$env:DKP_MCP_URL = "https://devkernelpulse.org/api/mcp"
$env:DKP_API_KEY = "dkp_live_YOUR_NON_ADMIN_TEST_KEY"
$env:DKP_REVOKED_API_KEY = "dkp_live_YOUR_REVOKED_KEY"
node local.dialog\mcp-smoke.mjs
Remove-Item Env:DKP_API_KEY, Env:DKP_REVOKED_API_KEY -ErrorAction SilentlyContinue
```

> Never commit API keys or paste live `dkp_live_...` tokens into logs, issues, or pull requests. Always revoke temporary test keys after verification.

---

## 4. Quick Manual Checks

```bash
# Confirm MCP gate is enabled (expect HTTP 401, not 404)
node -e "fetch('https://devkernelpulse.org/api/mcp',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}).then(r=>console.log(r.status))"

# Confirm published CLI binaries execute cleanly
npx --yes --package=@devkernelpulse/cli@2.8.2 dkp help
```
