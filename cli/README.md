# @devkernelpulse/cli

Official DevKernelPulse CLI (`dkp`) and hardened MCP stdio proxy (`dkp-mcp`).

## Requirements
- Node.js `>=18.0.0`
- A valid `dkp_live_...` API key for authenticated commands and `dkp-mcp`

## Usage

```bash
# Install globally
npm install -g @devkernelpulse/cli

# Native CLI
DKP_LIVE_API_KEY="dkp_live_..." dkp status
dkp notarize ./path/to/file.ts

# Or without global install
DKP_LIVE_API_KEY="dkp_live_..." npx -p @devkernelpulse/cli dkp status

# Hardened MCP stdio proxy (forwards to POST /api/mcp over HTTPS)
DKP_API_KEY="dkp_live_..." dkp-mcp
```

## Security Notes
- HTTPS is enforced by default and only DevKernelPulse hosts are allowed (`devkernelpulse.org`, `www.devkernelpulse.org`, `api.devkernelpulse.org`).
- Redirects (`3xx`) are rejected so credentials are never forwarded across origins.
- Localhost HTTP requires `DKP_ALLOW_LOCALHOST=true` (`dkp`) or `DKP_MCP_ALLOW_LOCALHOST=true` (`dkp-mcp`).
