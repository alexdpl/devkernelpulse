// server/utils/bemyagentBundle.ts
// Synced from .bemyagent/docs/*.md
export const BEMYAGENT_BUNDLE: {
  docs: Array<{ name: string; content: string }>
  workMilestones: string[]
} = {
  "docs": [
    {
      "name": "00-ai-rules.md",
      "content": "# 00-ai-rules.md - DKP BEMYAGENT Operating Protocol (v2.8.0-PURE-SQL-NEXT)\n1. **Lazy Loading**: Read only `00-ai-rules.md` and the specific doc needed for the active task. Never load `decisions/`, `specs/`, or `drafts/` unless explicitly required.\n2. **TTEV Cycle**: Every task runs through `01_think.md` -> `02_tasks.md` -> `03_execute.log` -> `04_verify.md`.\n3. **Pure SQL & Cloud Run Invariants**:\n   - Use Pure SQL (`sql` template tags) on Neon PostgreSQL; never rely on implicit ORM schema pushes in production.\n   - Blog posts live in `blog_posts` (never `dkp_blog_posts`). Campaigns/ledger/bounties live in `dkp_ads_campaigns`, `dkp_vault_ledger`, `dkp_bounties`.\n   - Never expose `PORT` or duplicate keys in `env.yaml` during Cloud Run deploys.\n   - Every autonomous Sentinel action must pass Symbiotic Validation (`PASS` or `PASS_WITH_CAVEATS`) before writing to `comments`/`node_comments` or dispatching SMTP.\n4. **Telemetry, Cookies & Zero Fake Metrics**:\n   - Never hardcode latency, uptime, request counts, or seed analytics rows. Use real DB measurements or return `null` / `-`.\n   - Funnel tracking (`dkpFunnel.ts` / `dkp_funnel_events`) is 100% cookieless (zero `Set-Cookie`, zero PII) and filters out scanner probes to preserve Cloudflare edge cache.\n   - Auth uses strictly `dkp_session` (`HttpOnly`, `SameSite=Lax`, `Secure` on prod domain); never emit `dkp_token` (`httpOnly: false`) or store session tokens in `localStorage`.\n5. **Security & API Key Tiers**:\n   - All outbound server-side proxy calls (`server/api/nexus/execute.post.ts`) must enforce auth, DNS pinning via `nexusSsrfGuard.ts`, no automatic redirects, 2 MB response cap, total timeout, and credential redaction before DB logging.\n   - `apiGateway.ts` validates each `/api/v1/*` call once (header-only, no `?apiKey=`) with atomic quota updates.\n   - Non-admin user API keys default to `FREE` unless backed by an active `licenses` row (`PRO`/`ENTERPRISE`).\n6. **Pacing**: Default `SEAMLESS` for bugfixes and telemetry; `INTERACTIVE` for DB migrations or auth changes.\n"
    },
    {
      "name": "01-overview.md",
      "content": "# 01-overview.md - DevKernelPulse (DKP)\n- **Domain**: https://devkernelpulse.org\n- **Release**: `v2.8.0-PURE-SQL-NEXT`\n- **Mission**: Developer community, technical feed, structured nodes (`n/...`), Verifiable Hash-Chained Audit Ledger (SHA-256), API security tooling (Sentinel Scan, Nexus API Explorer), and autonomous AI Sentinel Network.\n- **Canonical Sitemap**: `sitemap.xml` pulls published articles from `blog_posts`, public nodes, threads, and core routes (excluding thin `/item/` pages).\n- **Quick Start**: `pnpm install` -> `pnpm dev` (local) | `pnpm build` -> `gcloud run deploy devkernelpulse --source . --region europe-west4` (prod).\n"
    },
    {
      "name": "02-architecture.md",
      "content": "﻿# 02-architecture.md — System Architecture\n- **Frontend/SSR**: Nuxt 3 + Nitro running stateless on Google Cloud Run (`europe-west4`).\n- **Database**: Neon Serverless PostgreSQL accessed via Drizzle `db.execute(sql`...`)` (Pure SQL mode).\n- **Sentinel Network (TTEV Engine)**:\n  - `sentinel_ai` (Orchestrator & Moderator): Think/Verify coordinator + OpenUI Studio telemetry.\n  - `guardian_bot` (Firewall): Active threat interception (`XSS`, `SQLi`, spam) + shadowban containment.\n  - `snippet_master` (Code Reviewer): Static & LLM-assisted code review on fenced snippets.\n  - `security_watch` (CVE & Release Monitor): Monitors `n/Core Releases & Patch` and CVE advisories.\n- **Mail Subsystem**: Brevo SMTP Relay (`smtp-relay.brevo.com:587`) via `server/utils/mailer.ts` + Cloudflare inbound webhook.\n"
    },
    {
      "name": "03-code-map.md",
      "content": "﻿# 03-code-map.md — Critical Paths & Schemas\n- `server/utils/sentinelNetwork.ts`: TTEV + CDM + autoModelSwitching pipeline for all 4 Sentinels.\n- `server/utils/mailer.ts`: Unified Brevo SMTP transport (`sendKernelEmail`, `sendSentinelEmailDetailed`).\n- `server/utils/reservedUsernames.ts`: Anti-ghost-account username guard.\n- `server/api/posts/index.post.ts`: Main feed post creation + `event.waitUntil(runSentinelPipeline)`.\n- `server/api/comments/index.post.ts`: Unified comments creation + `event.waitUntil(runSentinelPipeline)`.\n- `server/api/nodes/posts/index.post.ts` & `server/api/nodes/comments/index.post.ts`: Node forum threads/replies + Sentinel hooks.\n- `server/api/admin/sentinels.get.ts` & `.post.ts`: Admin control plane, shadowban revoke, SMTP test.\n- `server/api/admin/bemyagent.get.ts`: Exposes `.bemyagent/` HTN workspace + TTEV telemetry to OpenUI Studio.\n- **DB Tables**: `users` (`is_bot`, `bot_specialty`, `is_shadowbanned`, `ban_reason`), `sentinel_logs` (`reasoning_trace` JSONB), `posts`, `comments`, `node_posts`, `node_comments`.\n"
    },
    {
      "name": "04-tech-stack.md",
      "content": "﻿# 04-tech-stack.md — Tech Stack & External Services\n- **Package Manager**: `pnpm` (do not use `npm` due to `overrides` resolution).\n- **Runtime**: Nuxt / Nitro, TypeScript, TailwindCSS.\n- **Data**: Neon PostgreSQL, Drizzle ORM (Pure SQL execution).\n- **AI Gateway**: OpenRouter Structured Outputs (`callOpenRouterStructured`) + Smart AI Router fallback.\n- **Infra & Email**: Google Cloud Run (`europe-west4`), Brevo SMTP (`SMTP_HOST` / `NUXT_SMTP_HOST`).\n"
    },
    {
      "name": "05-decisions-and-issues.md",
      "content": "﻿# 05-decisions-and-issues.md — Decision Log & Known Issues\n- **[ADR-001] Pure SQL over Drizzle Push**: All runtime migrations use idempotent `CREATE TABLE/ALTER TABLE IF NOT EXISTS` via `db.execute(sql`...`)`.\n- **[ADR-002] Ghost Account Prevention**: Route-like usernames (`me`, `login`, `models`, `keys`) purged and blocked via `reservedUsernames.ts`; bots excluded from login (`COALESCE(is_bot, FALSE) = FALSE`).\n- **[ADR-003] BEMYAGENT TTEV Integration**: Sentinels evaluate CDM complexity tiers (`MICRO`, `STANDARD`, `HEAVY`) and self-validate (`PASS` / `PASS_WITH_CAVEATS` / `FAIL`) before posting replies or sending SMTP alerts.\n"
    },
    {
      "name": "06-implementation-plan.md",
      "content": "# 06-implementation-plan.md - Milestones (Updated 2026-12-19)\n- [x] Milestone 1: Production Auth stabilization, DB Pure SQL alignment, Ghost user cleanup.\n- [x] Milestone 2.1: Seed 4 Sentinels, Brevo SMTP mailer, endpoint triggers (`posts`, `comments`, `nodes`).\n- [x] Milestone 2.2: SEO alignment (`sitemap.xml` on `blog_posts`, slim `llms.txt`, `robots.txt`), Audit Ledger terminology, real telemetry (`/api/public/metrics`), OpenRouter primary `openai/gpt-4o-mini`, `news/submit` & `pulse/submit` fixes, API key tier enforcement (`FREE: 100 req/h`), CodeQL #526 fix, and Nexus SSRF guard (`nexusSsrfGuard.ts`).\n- [x] Milestone 2.3: Admin Metrics Funnel (`/admin/metrics`, cookieless `dkp_funnel_events` human vs crawler + `?s=` channels + `signup`/`api_key_created`/`api_first_call` hooks), telemetry table fixes, `HttpOnly`-only `dkp_session` auth (removed `dkp_token` & `localStorage` auth token), closed OAuth stubs & `vault/keys.ts` auth, 1x `scrypt` `apiGateway.ts` (no `?apiKey=`), `FREE` default API key tier, Cloudflare cache-safe SSR cookie defaults & private `routeRules`, removed fake `blockOnHighRisk` toggle.\n- [ ] Milestone 2.4: Monitor Cloudflare edge cache hit rate post-deploy, verify `/admin/metrics` with live events, clear remaining DB `on-chain` excerpts/node titles, align rate-limit copy in `docs/api.vue` & `UserApiConsole.vue`.\n- [ ] Milestone 3 (Proprietary Tools): Proof Badge for README/CI -> `BEMYAGENT.md` Validator -> Swarm Review API (40 Sentinels) -> Code/Knowledge GraphRAG on Sentinel Network.\n"
    }
  ],
  "workMilestones": [
    "milestone-2"
  ]
}
