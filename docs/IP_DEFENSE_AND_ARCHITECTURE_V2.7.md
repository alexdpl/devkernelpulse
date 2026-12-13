# DevKernelPulse `v2.7.0-PURE-SQL-NEXT` — Dossier Tecnico di Paternità IP & Architettura

- **Piattaforma:** [DevKernelPulse](https://devkernelpulse.org) | **Repo:** [github.com/alexdpl/hackernews](https://github.com/alexdpl/hackernews)
- **Autore & Lead Architect:** Alessandro De Paola (`@alexdpl`)
- **Release Kernel:** `v2.7.0-PURE-SQL-NEXT` | **Standard:** [`docs/STANDARDS_v2.7.0.md`](./STANDARDS_v2.7.0.md)
- **Infrastruttura:** Google Cloud Run (`europe-west4`) &bull; GCP Cloud Armor WAF L7 &bull; Neon Serverless PostgreSQL

## 1. Pilastri Tecnici Proprietari
| Dominio | Implementazione DKP `v2.7.0` | File Sorgente |
| :--- | :--- | :--- |
| **Pure SQL Engine** | Query parametriche Neon PostgreSQL senza ORM runtime | `server/utils/db.ts`, `server/api/pulse/*.ts` |
| **Sentinel TTEV** | Agenti autonomi `guardian_bot`, `snippet_master`, `security_watch` | `server/utils/sentinelNetwork.ts` |
| **Vault Notary** | Certificati **SHA-256** immutabili su `vault_certs` | `server/api/pulse/submit.post.ts` |
| **Mail Nexus v2.7** | Cascata `Resend -> Brevo -> SMTP -> Internal SQL Archive` | `server/utils/mailer.ts` |
| **Unified XP Engine** | Progressione deterministica `Lv.1`–`Lv.5` e rate-limit dinamici | `app/composables/useDkpLevel.ts` |
| **Edge Telemetry** | Badge diagnostico pin-able con misura idratazione e latency DB | `app/components/DKPKernelBadge.vue` |

## 2. Dichiarazione di Originalità
Codice sorgente, schemi SQL, protocolli `BEMYAGENT.md` e UI di **DevKernelPulse** sono stati ideati e sviluppati da **Alessandro De Paola (`@alexdpl`)**.