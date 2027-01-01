# @devkernelpulse/cli

[![npm version](https://img.shields.io/npm/v/@devkernelpulse/cli?color=06b6d4)](https://www.npmjs.com/package/@devkernelpulse/cli)
[![license](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)
[![node](https://img.shields.io/badge/node-%3E%3D18.0.0-10b981.svg)](https://nodejs.org/)

Official **MIT-licensed** DevKernelPulse CLI (`dkp`) and hardened **Model Context Protocol (MCP)** stdio NDJSON proxy (`dkp-mcp`).

* **Version:** `2.8.2` *(aligns license to `MIT`; supersedes `2.8.0` metadata issue and `2.8.1` `UNLICENSED` tag)*
* **Homepage:** [https://devkernelpulse.org](https://devkernelpulse.org)
* **Repository:** [https://github.com/alexdpl/devkernelpulse/tree/main/cli](https://github.com/alexdpl/devkernelpulse/tree/main/cli)
* **Issues:** [https://github.com/alexdpl/devkernelpulse/issues](https://github.com/alexdpl/devkernelpulse/issues)
* **License:** [`MIT`](./LICENSE)
* **Engines:** `node >= 18.0.0`

---

## Install & Run

Run on demand with `npx`:

```bash
npx --yes --package=@devkernelpulse/cli@2.8.2 dkp help
```

Or install globally:

```bash
npm install -g @devkernelpulse/cli
```

Published binaries:

* `dkp` (`./dkp.mjs`)
* `dkp-mcp` (`./dkp-mcp.mjs`)

---

## `dkp` CLI Commands

```text
dkp <status | scan | notarize <file> [--publish]>
```

| Command | Description |
| :--- | :--- |
| `dkp status` | Check connectivity and API status |
| `dkp scan` | Run a Sentinel security scan via the DevKernelPulse API |
| `dkp notarize <file> [--publish]` | Compute/notarize verification evidence for a file (optional `--publish` flag) |

### `dkp` Environment Variables

| Variable | Purpose |
| :--- | :--- |
| `DKP_API_KEY` / `DKP_LIVE_API_KEY` | API key (`dkp_live_...`) used for authenticated calls |
| `DKP_BASE_URL` | Target API origin (defaults to production `https://devkernelpulse.org`) |
| `DKP_ALLOW_LOCALHOST` | Set `true` only for local HTTP development (`http://localhost:...`) |
| `DKP_ALLOW_CUSTOM_HOST` | Set `true` to explicitly allow a non-default HTTPS host |
| `DKP_TIMEOUT_MS` | Request timeout override in milliseconds |

---

## `dkp-mcp` Hardened Stdio Proxy

`dkp-mcp` bridges stdio NDJSON MCP clients (IDEs, desktop agents, CLI tools) to the live remote endpoint `https://devkernelpulse.org/api/mcp`.

```bash
export DKP_API_KEY="dkp_live_your_api_key_here"
dkp-mcp
```

### `dkp-mcp` Environment Variables

| Variable | Required | Purpose |
| :--- | :---: | :--- |
| `DKP_API_KEY` | Yes | Bearer key (`dkp_live_...`). Proxy refuses to start if missing. |
| `DKP_MCP_URL` | No | Target MCP endpoint URL (default: `https://devkernelpulse.org/api/mcp`) |
| `DKP_MCP_ALLOW_LOCALHOST` | No | Set `true` only when pointing at a local HTTP dev server |
| `DKP_MCP_ALLOW_CUSTOM_HOST` | No | Set `true` to allow a custom HTTPS host |
| `DKP_MCP_TIMEOUT_MS` | No | Upstream HTTP timeout override in milliseconds |

### Example MCP Client Configuration

```json
{
  "mcpServers": {
    "devkernelpulse": {
      "command": "npx",
      "args": ["--yes", "--package=@devkernelpulse/cli@2.8.2", "dkp-mcp"],
      "env": {
        "DKP_API_KEY": "dkp_live_your_api_key_here"
      }
    }
  }
}
```

---

## Security Guardrails

Both binaries enforce strict defensive defaults:

* Refuses to start `dkp-mcp` without `DKP_API_KEY`.
* Rejects insecure `http://` external URLs (e.g., `http://evil.example`).
* Rejects unauthorized custom HTTPS hosts unless `DKP_ALLOW_CUSTOM_HOST=true` / `DKP_MCP_ALLOW_CUSTOM_HOST=true`.
* Requires explicit `DKP_ALLOW_LOCALHOST=true` / `DKP_MCP_ALLOW_LOCALHOST=true` for local HTTP testing.
* Hardens URL, redirect, and dotenv checks in `dkp.mjs`.
* Preserves strict NDJSON framing on stdout, keeps JSON-RPC notifications silent, preserves ordering across modern (`2026-07-28`) and legacy (`2025-11-25`) protocol requests, and propagates parse errors (`-32700`).

See [`../docs/MCP-SERVER.md`](../docs/MCP-SERVER.md) for the full upstream server contract.

---

## License

`@devkernelpulse/cli` is licensed under the **MIT License** — see [`./LICENSE`](./LICENSE) and `cli/package.json`.  
Core DevKernelPulse platform components follow the root [`LICENSE`](../LICENSE) file (Proprietary — All Rights Reserved).
