## Summary

<!-- Briefly describe what this PR changes and why. -->

## Type of Change

- [ ] `feat` (new feature)
- [ ] `fix` (bug / security fix)
- [ ] `docs` (documentation / README / repo metadata)
- [ ] `chore` / `ci` (dependencies, workflows, maintenance)

## Scope

- [ ] Core platform (`app/` / `server/`)
- [ ] `@devkernelpulse/sdk` (`sdk/`)
- [ ] `@devkernelpulse/cli` / `dkp-mcp` (`cli/`)
- [ ] MCP server (`/api/mcp`)
- [ ] Documentation / Licensing (`docs/`, `README.md`, `LICENSE`, `.github/`)

## Verification Checklist

- [ ] No secrets, `.env` values, or `dkp_live_...` tokens included
- [ ] Local scratch files (e.g., `local.dialog/`) excluded
- [ ] `package.json` URLs are plain HTTPS strings (no Markdown links)
- [ ] Open-Core licensing boundary respected (`MIT` for `sdk/` and `cli/`, Proprietary for root)
- [ ] Dual-era MCP contract (`2026-07-28` & `2025-11-25`) respected (if applicable)
- [ ] CI, CodeQL, Gitleaks, and Dependency Audit checks expected green
