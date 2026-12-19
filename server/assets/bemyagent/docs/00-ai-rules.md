# 00-ai-rules.md - DKP BEMYAGENT Operating Protocol (v2.8.0-PURE-SQL-NEXT)
1. **Lazy Loading**: Read only `00-ai-rules.md` and the specific doc needed for the active task. Never load `decisions/`, `specs/`, or `drafts/` unless explicitly required.
2. **TTEV Cycle**: Every task runs through `01_think.md` -> `02_tasks.md` -> `03_execute.log` -> `04_verify.md`.
3. **Pure SQL & Cloud Run Invariants**:
   - Use Pure SQL (`sql` template tags) on Neon PostgreSQL; never rely on implicit ORM schema pushes in production.
   - Blog posts live in `blog_posts` (never `dkp_blog_posts`). Campaigns/ledger/bounties live in `dkp_ads_campaigns`, `dkp_vault_ledger`, `dkp_bounties`.
   - Never expose `PORT` or duplicate keys in `env.yaml` during Cloud Run deploys.
   - Every autonomous Sentinel action must pass Symbiotic Validation (`PASS` or `PASS_WITH_CAVEATS`) before writing to `comments`/`node_comments` or dispatching SMTP.
4. **Telemetry, Cookies & Zero Fake Metrics**:
   - Never hardcode latency, uptime, request counts, or seed analytics rows. Use real DB measurements or return `null` / `-`.
   - Funnel tracking (`dkpFunnel.ts` / `dkp_funnel_events`) is 100% cookieless (zero `Set-Cookie`, zero PII) and filters out scanner probes to preserve Cloudflare edge cache.
   - Auth uses strictly `dkp_session` (`HttpOnly`, `SameSite=Lax`, `Secure` on prod domain); never emit `dkp_token` (`httpOnly: false`) or store session tokens in `localStorage`.
5. **Security & API Key Tiers**:
   - All outbound server-side proxy calls (`server/api/nexus/execute.post.ts`) must enforce auth, DNS pinning via `nexusSsrfGuard.ts`, no automatic redirects, 2 MB response cap, total timeout, and credential redaction before DB logging.
   - `apiGateway.ts` validates each `/api/v1/*` call once (header-only, no `?apiKey=`) with atomic quota updates.
   - Non-admin user API keys default to `FREE` unless backed by an active `licenses` row (`PRO`/`ENTERPRISE`).
6. **Pacing**: Default `SEAMLESS` for bugfixes and telemetry; `INTERACTIVE` for DB migrations or auth changes.
