# 🛠️ Tech Stack & Moduli Core

- Frontend & SSR: Nuxt 4 `(compatibilityVersion: 4`), Vue 3 Composition API, Tailwind CSS, PrismJS dinamico
- **Server Engine**: Nitro Engine (`node-server`) su Node.js 20/22
- **Database Layer**: Neon PostgreSQL Serverless in modalità ==Pure SQL== (query parametrizzate dirette + Drizzle schemaless, zero endpoint `/api/v2/`)
- **Official SDK**: `@devkernelpulse/sdk@1.2.0` (`sdk/`) pubblicato su **npm** (ESM + TypeScript)
- **Gestore Pacchetti**: PNPM (==v12+==) con workspace monorepo (==root + sdk==)
- **Language**: TypeScript (`Strict Mode`)
- **AI & Sentinel Network**: `server/utils/sentinelNetwork.ts`, `useSentinelGrammar.ts`, ==RBAC== *bots* (**DocKeeper** & **ArchGuard**) e `BEMYAGENT.md`
- **Testing Engine**: ==Vitest== (`Unit/Nuxt`) + ==Playwright== (`E2E`)

- **Infrastruttura & CI/CD**: Google Cloud Run (`europe-west4`), Cloud Build, GitHub Actions (`Vitest`, `CodeQL`, `Gitleaks`, `pnpm audit`)

# 🔒 Sentinel AI, Sicurezza & Sottodomini

devkernelpulse.org: Applicazione Web Principale (News, Editorial Blog, Community Nodes, Vault, Shop)

- **api.devkernelpulse.org**: Gateway API Pubblico con autenticazione **Bearer** `dkp_live_...`/`x-api-key`
- **mail.devkernelpulse.org**: Mail Nexus & Brevo v3 (**SMTP transazionale** + **Double Opt-In** + **Webhooks**)
- **Sicurezza Runtime**: Sessioni firmate `HMAC-SHA256`, sanitizzazione **HTML/URL** (`safeUrl`), rate limiting e blocco scrittura **DB** per i *bot* **Sentinel** (`can_modify_core_db = FALSE`)

# 📂 Struttura delle Cartelle

```schema
Plaintext
├── .github/              <-- Workflows CI/CD (CodeQL, Gitleaks, npm-audit, CI)
├── app/                  <-- Pagine Nuxt 4, componenti (DkpEditor, Nodes), composables
├── docs/                 <-- Documentazione tecnica (STANDARDS_v2.8.0.md, API-SPEC.md, ecc.)
├── drizzle/              <-- Migrazioni e schema SQL di riferimento
├── patches/              <-- Patch dipendenze (braces@3.0.3.patch)
├── sdk/                  <-- Pacchetto ufficiale @devkernelpulse/sdk (v1.1.0)
├── server/
│   ├── api/              <-- Endpoints Pure SQL (admin, blog, news, nodes, tools, user, vault)
│   ├── middleware/       <-- Security headers, sessioni HMAC & routing
│   └── utils/            <-- db.ts (Pure SQL), sentinelNetwork.ts, dkpComments.ts
├── tests/
│   ├── unit/             <-- Test unitari Vitest
│   ├── nuxt/             <-- Test componenti Nuxt Vitest
│   └── playwright/       <-- Test End-to-End browser
├── CONTRIBUTING.md
├── SECURITY.md
├── nuxt.config.ts
└── package.json
```

<!-- DKP-NEXUS-V265 -->
## ⚡ DKP Nexus API Explorer (Kernel v2.8.0 Pure SQL Next)

Il **DKP Nexus API Explorer** (/tools/nexus-api-explorer) è il quarto pilastro SaaS di **DevKernelPulse**, affiancato a **Sentinel Scan**, **Proof-of-Code Vault SHA-256**, **OpenUI Studio** e **Mail Nexus**:

- **Sentinel Pre-Flight Guard:** Ispeziona ogni richiesta HTTP prima dell'invio bloccando vettori **SQL Injection**, **XSS**, **SSRF** verso reti interne/cloud metadata (169.254.169.254) e chiavi API esposte in query string.
- **Smart OpenAPI 3.1 Generator (BEMYAGENT.md):** Inferisce automaticamente schemi JSON, formati (uuid, date-time, uri) e specifiche OpenAPI 3.1 dalle risposte reali testate.
- **AI Auto-Healing Engine:** Analizza errori 400, 401, 404 e 422 confrontandoli con lo storico 200 OK (
exus_request_history) e propone patch JSON/URL applicabili con un click.
- **Encrypted Team Workspaces:** Sincronizza collection e variabili d'ambiente (dkp_live_...) cifrate lato client con **WebCrypto AES-GCM-256** su **Neon PostgreSQL** (europe-west4).