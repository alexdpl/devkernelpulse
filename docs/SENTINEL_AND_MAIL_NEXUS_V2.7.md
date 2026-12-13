# Sentinel Network & DKP Mail Nexus (`v2.8.0-PURE-SQL-NEXT`)

- **Endpoint Cron:** `/api/sentinel/cron` (`POST` e `GET`)
- **Autenticazione:** `Authorization: Bearer <CRON_SECRET | dkp_live_...>` oppure header `x-cron-secret`
- **Cascata Mail:** `RESEND_API_KEY` -> `BREVO_API_KEY` -> `SMTP_HOST` -> `pulse_mail_messages`