# Upgrade Guide — v2.8.2 Ecosystem & Open-Core Licensing Alignment

Key changes and migration steps moving from `v2.7.0-PURE-SQL` / `2.8.0` / `2.8.1` to the **`v2.8.2`** SDK, CLI, and Open-Core licensing alignment.

---

## 1. Upgrade `@devkernelpulse/cli` to `2.8.2` (`MIT`)

* `2.8.2` switches package license metadata from `UNLICENSED` to **`MIT`** (`cli/LICENSE`) so corporate CI/CD compliance tools can run `dkp` and `dkp-mcp` freely.
* Also supersedes `2.8.0`, which had malformed Markdown-formatted URLs in `package.json`.

```bash
npx --yes --package=@devkernelpulse/cli@2.8.2 dkp help
# or
npm install -g @devkernelpulse/cli@2.8.2
```

## 2. Upgrade `@devkernelpulse/sdk` to `2.8.2` (`MIT`)

```bash
npm install @devkernelpulse/sdk@2.8.2
```

* Sends `User-Agent: DKP-SDK/2.8.2`.
* Includes explicit `sdk/LICENSE` (`MIT`) and complete typed API reference in `sdk/README.md`.
* Note: `submitSignal` (`/api/pulse/submit`) is deprecated and returns a local stub `HTTP 410`.

## 3. Open-Core Licensing Boundary

* `sdk/` (`@devkernelpulse/sdk`) — `MIT` (`sdk/LICENSE`)
* `cli/` (`@devkernelpulse/cli`) — `MIT` (`cli/LICENSE`)
* Root platform (`app/`, `server/`, schemas, engine) — `Proprietary — All Rights Reserved` (`LICENSE`, root `package.json` `"private": true`, `"license": "UNLICENSED"`, `"homepage": "https://devkernelpulse.org"`).

## 4. Update API Key Revocation Calls (Integrations / Frontend)

Replace any legacy `DELETE /api/user/keys` or `DELETE /api/user/keys/:id` calls with:

```http
POST /api/user/keys/revoke
Content-Type: application/json

{ "id": 123 }
```

And key generation with `POST /api/user/keys/generate` (reads `res.keyData` and one-time `res.rawApiKey`). Fixed in commit `3e36ae9`.

## 5. Enable the Production MCP Endpoint

Ensure `DKP_MCP_ENABLED=true` is set in your deployment environment (if unset, `/api/mcp` returns `HTTP 404` by design). On Cloud Run, always use `--update-env-vars` rather than `--set-env-vars`:

```bash
gcloud run services update devkernelpulse --region europe-west4 --update-env-vars DKP_MCP_ENABLED=true
```

Verify with an unauthenticated `POST /api/mcp` — expect **`401`** (not `404`).

## 6. Database Schema Check (`dkp_api_keys`)

If upgrading an older Neon database created before `last_used_at` was tracked on `dkp_api_keys`, run:

```sql
ALTER TABLE dkp_api_keys
  ADD COLUMN IF NOT EXISTS last_used_at TIMESTAMPTZ NULL;
```
