# DevKernelPulse `v2.8.0-PURE-SQL-NEXT` — Dossier Tecnico di Paternità IP & Prior Art

- **Piattaforma:** [DevKernelPulse](https://devkernelpulse.org) | **Repo:** [github.com/alexdpl/devkernelpulse](https://github.com/alexdpl/devkernelpulse)
- **Autore & Lead Architect:** Alessandro De Paola (`@alexdpl`)
- **Release Tag:** `v2.8.0-PURE-SQL-NEXT` | **Standard:** [`docs/STANDARDS_v2.8.0.md`](./STANDARDS_v2.8.0.md)
- **Infrastruttura:** Google Cloud Run (`europe-west4`) &bull; GCP Cloud Armor WAF L7 &bull; Neon Serverless PostgreSQL

## 1. Architettura Proprietaria & Elementi Distintivi (Prior Art)
| Componente | Innovazione Tecnica DKP `v2.8.0` | File Sorgente |
| :--- | :--- | :--- |
| **Pure SQL Engine** | Query parametriche dirette su Neon PostgreSQL senza ORM runtime (< 15 ms) | `server/utils/db.ts`, `server/api/pulse/*.ts` |
| **XP-to-Infrastructure Coupling** | Gamification `Lv.1`–`Lv.5` (`useDkpLevel`) accoppiata dinamicamente ai rate-limit API e ai permessi Vault/Sentinel | `app/composables/useDkpLevel.ts`, `server/api/user/gamification.get.ts` |
| **Sentinel TTEV Network** | Pipeline autonoma `Think -> Task -> Execute -> Symbiotic Validate` con audit SAST, quarantena e report schedulati | `server/utils/sentinelNetwork.ts` |
| **Proof-of-Code Vault Ledger** | Notarizzazione crittografica **SHA-256** persistita su `vault_certs` | `server/api/pulse/submit.post.ts` |
| **Mail Nexus v2.8** | Dispatch resiliente in cascata `Resend -> Brevo -> SMTP -> pulse_mail_messages` | `server/utils/mailer.ts` |

## 2. Tutela della Paternità Intellettuale
Tutti gli schemi relazionali, la logica di accoppiamento tra reputazione XP e quote infrastrutturali, il protocollo `BEMYAGENT.md` e la UI di **DevKernelPulse** sono opere originali progettate e sviluppate da **Alessandro De Paola (`@alexdpl`)**, con cronologia Git verificabile su `main` e release taggata `v2.8.0-PURE-SQL-NEXT`.