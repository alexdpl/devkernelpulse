# DevKernelPulse — Engineering & Security Standards (`v2.8.0-PURE-SQL-NEXT`)

> **Canonical Specification:** `docs/STANDARDS_v2.8.0.md` (allineato ai pacchetti `v2.8.2` MIT)
> **Lead Architect:** Alessandro De Paola (`@alexdpl`)
> **Stack:** Nuxt 4 (Nitro Server Engine) &bull; Neon Serverless PostgreSQL (Pure SQL) &bull; GCP Cloud Run (`europe-west4`)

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

## 4. Open-Core Packages (MIT, `v2.8.2`) & Dual-Era MCP Standard
- **Pacchetti npm pubblici (licenza `MIT`)**:
  - `@devkernelpulse/sdk@2.8.2`: client TypeScript/Node.js con header `User-Agent: DKP-SDK/2.8.2`.
  - `@devkernelpulse/cli@2.8.2` (`Node >= 18.0.0`): binari `dkp` (`status`, `scan`, `notarize <file> [--publish]`) e `dkp-mcp` (proxy stdio hardened).
- **Hardening CLI/MCP locale**: HTTPS obbligatorio (`http` solo su localhost con flag esplicito), host custom esplicito, redirect `3xx` rifiutati e blocco override di host/flag dal `.env` locale.
- **Server MCP remoto (`POST /api/mcp`)**:
  - Richiede `Authorization: Bearer dkp_live_...` (`401` senza token), quota mensile atomica e RPM fail-closed.
  - Revisioni supportate: `2026-07-28` (`server/discover` + header Streamable HTTP `MCP-Protocol-Version`, `Mcp-Method`, `Mcp-Name`) e legacy `2025-11-25` (`initialize`).
  - Tool read-only esposti: `sentinel_scan_code` e `sentinel_graphrag_audit`.
- **Revoca chiavi API**: flusso dashboard allineato a `POST /api/user/keys/revoke`.