# DevKernelPulse v2.8.2 — Open-Core Licensing, SDK Reference & Dual-Era MCP Alignment

Production release aligning **`@devkernelpulse/sdk@2.8.2` (`MIT`)**, **`@devkernelpulse/cli@2.8.2` (`MIT`)**, explicit **Open-Core licensing**, complete typed SDK documentation, and live dual-era **MCP Server** docs.

## Highlights

* **Clear Open-Core Licensing**
  * `@devkernelpulse/sdk@2.8.2` (`sdk/LICENSE`) — **`MIT`**
  * `@devkernelpulse/cli@2.8.2` (`cli/LICENSE`) — switched from `UNLICENSED` to **`MIT`** for zero-friction CI/CD and commercial integration
  * Core platform (`LICENSE`, root `package.json`) — explicitly marked **Proprietary — All Rights Reserved** (`"private": true`, `"license": "UNLICENSED"`, `"homepage": "https://devkernelpulse.org"`)
* **Published npm Packages (`2.8.2`)**
  * `@devkernelpulse/sdk@2.8.2` (`User-Agent: DKP-SDK/2.8.2`) — [npm](https://www.npmjs.com/package/@devkernelpulse/sdk)
  * `@devkernelpulse/cli@2.8.2` (`dkp` + hardened `dkp-mcp`, `node >= 18.0.0`) — [npm](https://www.npmjs.com/package/@devkernelpulse/cli)
* **Complete SDK API Reference & Repo Docs Overhaul**
  * New `v2.8.2` cover banner and investor-ready `README.md` with live workflow & npm badges
  * Full method-by-method `sdk/README.md` derived directly from `sdk/index.ts` (`sentinel`, `vault`, `blog`, `ai`, `openui`, `request`, `verifyKey`, `runSentinelScan`, deprecated `submitSignal` stub)
  * Dedicated `docs/MCP-SERVER.md`, refreshed `cli/README.md`, `docs/API-SPEC.md`, `docs/ARCHITECTURE.md`, `docs/CLI_AND_SDK_V2.8.md`, `docs/TESTING.md`, `docs/UPGRADE.md`, `SECURITY.md`, `CONTRIBUTING.md`, `.env.example`, and GitHub Issue/PR templates
* **Live Dual-Era MCP Server (`POST https://devkernelpulse.org/api/mcp`)**
  * Modern Streamable HTTP (`2026-07-28`, `server/discover`) and legacy (`2025-11-25`, `initialize`) support
  * Read-only `sentinel_scan_code` (SHA-256 evidence; optional OpenRouter AI scan up to 6,000 chars) and `sentinel_graphrag_audit` (`dkp_public`, zero Vault writes, cache-aware telemetry)
  * Atomic monthly quotas, fail-closed RPM limiting (`503`), auth-failure throttling (`429`), `.strict()` schema validation (`-32602` does not burn quota)

## Upgrade

```bash
npm install @devkernelpulse/sdk@2.8.2
npx --yes --package=@devkernelpulse/cli@2.8.2 dkp help
```

See `docs/UPGRADE.md` for API key revocation (`POST /api/user/keys/revoke`), `DKP_MCP_ENABLED=true`, and database checks.
