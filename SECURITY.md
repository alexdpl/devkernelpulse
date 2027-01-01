# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in DevKernelPulse (`devkernelpulse.org`), `/api/mcp`, `@devkernelpulse/sdk`, or `@devkernelpulse/cli`, **please report it privately — do not open a public GitHub issue.**

* **Email:** `security@devkernelpulse.org`
* **Include:** Affected component/endpoint, clear reproduction steps (using only test/non-production accounts), expected vs. actual impact, and suggested remediation if available.

We will acknowledge receipt and coordinate disclosure responsibly once a fix is verified and deployed.

## Supported Versions

| Component | Supported Version | License |
| :--- | :--- | :--- |
| Core platform (`alexdpl/devkernelpulse`) | `main` / `v2.8.x` | Proprietary ([`LICENSE`](LICENSE)) |
| `@devkernelpulse/sdk` | `2.8.2` | `MIT` ([`sdk/LICENSE`](sdk/LICENSE)) |
| `@devkernelpulse/cli` (`dkp`, `dkp-mcp`) | `2.8.2` *(upgrade from `2.8.0`/`2.8.1`)* | `MIT` ([`cli/LICENSE`](cli/LICENSE)) |

## Active Security Controls

* **Automated scanning:** CodeQL SAST (`.github/workflows/codeql.yml`), Gitleaks secret scanning (`.github/workflows/secret-scanning.yml`), `npm-audit` dependency checks (`.github/workflows/npm-audit.yml`), and Dependabot updates.
* **API & MCP hardening:** Bearer token verification against active key state, auth-failure rate throttling (`429`), fail-closed RPM limiting (`503` on DB failure), atomic monthly quotas, strict `Origin` / `Content-Type` validation, and `.strict()` JSON-RPC parameter validation.
* **CLI & proxy hardening:** Blocks arbitrary insecure HTTP and unapproved custom HTTPS hosts by default, requires explicit opt-in flags for localhost/custom hosts, rejects unsafe redirects, and preserves NDJSON stdio isolation.
* **Read-only MCP defaults:** `sentinel_scan_code` runs deterministic checks when `useAi=false` (only sending up to 6,000 chars to OpenRouter when `useAi=true`); `sentinel_graphrag_audit` runs read-only on `dkp_public` with zero Vault writes.

## Key Hygiene

Never paste or commit `dkp_live_...` keys in issues, pull requests, screenshots, or chat logs. If a key is ever exposed, revoke it immediately via the dashboard (`POST /api/user/keys/revoke`).
