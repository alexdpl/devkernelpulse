# 🧪 Guida al Testing: Vitest & Playwright (DKP Kernel v2.8.0-PURE-SQL-NEXT)
In **DevKernelPulse** (==DKP Kernel v2.8.0-PURE-SQL-NEXT==) le suite di test unitarie, di componente ed **End-to-End** sono *isolate* e *integrat*e nei **Quality Gates CI/CD**.

## ⚡ 1. Unit & Component Tests (Vitest)
La configurazione **Vitest** gestisce sia i test unitari trasversali (`tests/unit/`) sia i componenti **Nuxt** (`tests/nuxt/`).

- Esecuzione completa:
```bash
pnpm exec vitest run --passWithNoTests
```
- Esecuzione in watch mode durante lo sviluppo:
```bash
pnpm exec vitest
```
## 🎭 2. End-to-End Browser Tests (Playwright)
I test **E2E** verificano i flussi critici (navigazione feed, rendering Markdown/code blocks, Nodes e form WCAG 2.1 AA) in `tests/playwright/`.

Esecuzione suite E2E:
```bash
pnpm exec playwright test
```
## 🛡️ 3. Quality Gates Pre-Deploy

Prima di ogni **push** su **main** o *deploy* su ==Google Cloud Run== (`europe-west4`):
```bash
pnpm run build:sdk
pnpm run build
pnpm exec vitest run --passWithNoTests
pnpm audit --prod --audit-level=high
```

<!-- DKP-NEXUS-V265 -->
## ⚡ DKP Nexus API Explorer (Kernel v2.8.0 Pure SQL Next)

Il **DKP Nexus API Explorer** (/tools/nexus-api-explorer) è il quarto pilastro SaaS di **DevKernelPulse**, affiancato a **Sentinel Scan**, **Proof-of-Code Vault SHA-256**, **OpenUI Studio** e **Mail Nexus**:

- **Sentinel Pre-Flight Guard:** Ispeziona ogni richiesta HTTP prima dell'invio bloccando vettori **SQL Injection**, **XSS**, **SSRF** verso reti interne/cloud metadata (169.254.169.254) e chiavi API esposte in query string.
- **Smart OpenAPI 3.1 Generator (BEMYAGENT.md):** Inferisce automaticamente schemi JSON, formati (uuid, date-time, uri) e specifiche OpenAPI 3.1 dalle risposte reali testate.
- **AI Auto-Healing Engine:** Analizza errori 400, 401, 404 e 422 confrontandoli con lo storico 200 OK (
exus_request_history) e propone patch JSON/URL applicabili con un click.
- **Encrypted Team Workspaces:** Sincronizza collection e variabili d'ambiente (dkp_live_...) cifrate lato client con **WebCrypto AES-GCM-256** su **Neon PostgreSQL** (europe-west4).