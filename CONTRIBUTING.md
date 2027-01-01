# Contributing to DevKernelPulse

Thank you for contributing to **DevKernelPulse** (`alexdpl/devkernelpulse`)!

## Repository Layout & Licensing Boundary

* `app/`, `server/` — Core Nuxt 4 + Nitro platform (**Proprietary — All Rights Reserved**, see root [`LICENSE`](LICENSE))
* `sdk/` — `@devkernelpulse/sdk` (`2.8.2`, **[`MIT`](sdk/LICENSE)**)
* `cli/` — `@devkernelpulse/cli` (`dkp` & `dkp-mcp`, `2.8.2`, **[`MIT`](cli/LICENSE)**)
* `docs/` — Technical specifications, architecture notes, and upgrade guides
* `tests/` — Automated contract/unit tests (e.g., `tests/unit/mcp-contract.spec.ts`)
* `.github/` — CI/CD workflows, issue templates, and PR template

## Before Opening a Pull Request

1. **Branch from `main`** with a focused scope and clear conventional commit message (`feat(...)`, `fix(...)`, `docs(...)`, `chore(...)`).
2. **Never commit secrets or local scratch files:** keep `.env` and `local.dialog/` out of Git. Use `.env.example` with placeholders only when documenting new environment variables.
3. **Preserve security invariants:**
   * Parameterize SQL queries cleanly (`@neondatabase/serverless` / Drizzle Pure SQL).
   * Keep API key checks enforcing `status = 'ACTIVE'` (`api_keys`) and `is_active = TRUE` (`dkp_api_keys`).
   * Keep MCP schemas `.strict()` and preserve dual-era compatibility (`2026-07-28` and `2025-11-25`).
   * Keep `dkp` / `dkp-mcp` host, redirect, and dotenv guardrails intact.
4. **Keep package metadata valid:** Use plain HTTPS URLs in `package.json` (never Markdown-formatted links) and preserve `MIT` license files inside `sdk/` and `cli/`.
5. **Run verification checks:** Ensure `pnpm build` succeeds and all GitHub Actions checks (CI, CodeQL, Gitleaks, Dependency Audit) pass.

## Reporting Bugs or Requesting Integrations

* Use the [Issue Templates](.github/ISSUE_TEMPLATE/) for bugs, feature requests, or `@devkernelpulse/sdk` / MCP integrations.
* For security vulnerabilities, follow [`SECURITY.md`](SECURITY.md) — **do not open a public issue**.
