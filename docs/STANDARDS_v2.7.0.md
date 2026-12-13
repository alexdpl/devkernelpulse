# DevKernelPulse — Engineering & Security Standards (`v2.8.0-PURE-SQL-NEXT`)

> **Canonical Specification:** `docs/STANDARDS_v2.8.0.md` (supersedes `docs/STANDARDS_v2.8.0.md`)
> **Lead Architect:** Alessandro De Paola (`@alexdpl`)
> **Stack:** Nuxt 3 (Nitro Edge) &bull; Neon Serverless PostgreSQL (Pure SQL) &bull; GCP Cloud Run (`europe-west4`)

## 1. Pure SQL & Zero-ORM Runtime Standard
- Query parametriche dirette su Neon PostgreSQL tramite Drizzle `sql\`...\`` senza ORM runtime (< 15 ms).
- Validazione rigorosa input, sanitizzazione anti-XSS e protezione honeypot/captcha su tutti gli endpoint mutativi.

## 2. Sentinel Network & `BEMYAGENT.md` TTEV Protocol
- Pipeline autonoma **TTEV (`Think -> Task -> Execute -> Symbiotic Validate`)**:
  - `MICRO`: lazy skip 0-token su contenuti benigni.
  - `STANDARD`: static AST + `google/gemini-2.0-flash-001` (`snippet_master`, `security_watch`).
  - `HEAVY`: quarantena immediata (`guardian_bot`) su XSS/SQLi/Spam o audit `google/gemini-2.5-pro`.
- Sweep schedulati deduplicati su `sentinel_logs` con esclusione automatica di payload di test.

## 3. DKP Mail Nexus v2.8 & Unified XP (`useDkpLevel`)
- Recapito resiliente in cascata: `Resend HTTPS -> Brevo HTTPS -> SMTP -> pulse_mail_messages`.
- Livelli unificati `Lv.1`–`Lv.5` sincronizzati tra `wallet.xp_balance` e `users.xp`.
- Notarizzazione SHA-256 su `vault_certs` e tracciamento consenso GDPR (`gdpr_accepted_at`).