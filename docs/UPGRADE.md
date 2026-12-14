# Upgrade Guide — v2.5-GOLD to DKP Kernel v2.8.0-PURE-SQL-NEXT

- **Pure SQL**: Migrated all endpoints to parameterized Neon PostgreSQL queries and removed \/api/v2/\.
- **SDK v1.2.0**: Published \@devkernelpulse/sdk@1.2.0\ with \sentinel\, \openui\, \ault\, \i\, \log\.
- **Environment**: Sync \.env\ variables (\DATABASE_URL\, \OPENROUTER_API_KEY\, \SMTP_*\, \STRIPE_*\) using \.env.example\ as reference.

<!-- DKP-NEXUS-V265 -->
## ⚡ DKP Nexus API Explorer (Kernel v2.8.0 Pure SQL Next)

Il **DKP Nexus API Explorer** (/tools/nexus-api-explorer) è il quarto pilastro SaaS di **DevKernelPulse**, affiancato a **Sentinel Scan**, **Proof-of-Code Vault SHA-256**, **OpenUI Studio** e **Mail Nexus**:

- **Sentinel Pre-Flight Guard:** Ispeziona ogni richiesta HTTP prima dell'invio bloccando vettori **SQL Injection**, **XSS**, **SSRF** verso reti interne/cloud metadata (169.254.169.254) e chiavi API esposte in query string.
- **Smart OpenAPI 3.1 Generator (BEMYAGENT.md):** Inferisce automaticamente schemi JSON, formati (uuid, date-time, uri) e specifiche OpenAPI 3.1 dalle risposte reali testate.
- **AI Auto-Healing Engine:** Analizza errori 400, 401, 404 e 422 confrontandoli con lo storico 200 OK (
exus_request_history) e propone patch JSON/URL applicabili con un click.
- **Encrypted Team Workspaces:** Sincronizza collection e variabili d'ambiente (dkp_live_...) cifrate lato client con **WebCrypto AES-GCM-256** su **Neon PostgreSQL** (europe-west4).