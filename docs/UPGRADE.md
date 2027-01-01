# Upgrade Guide — v2.8.1 Ecosystem Alignment

Key changes and migration steps moving from `v2.7.0-PURE-SQL` / `v2.8.0` to the `v2.8.1` SDK, CLI, and live MCP release.

---

## 1. Upgrade `@devkernelpulse/cli` to `2.8.1`

`@devkernelpulse/cli@2.8.0` contained malformed Markdown-formatted URLs in `package.json` metadata. **Upgrade to `2.8.1`:**

```bash
npx --yes --package=@devkernelpulse/cli@2.8.1 dkp help
# or
npm install -g @devkernelpulse/cli@2.8.1
```

## 2. Upgrade `@devkernelpulse/sdk` to `2.8.1`

```bash
npm install @devkernelpulse/sdk@2.8.1
```

* Sends `User-Agent: DKP-SDK/2.8.1`.
* Note: `submitSignal` is deprecated (`HTTP 410`).

## 3. Update API Key Revocation Calls (Integrations / Frontend)

Replace any legacy `DELETE /api/user/keys` or `DELETE /api/user/keys/:id` calls with:

```http
POST /api/user/keys/revoke
Content-Type: application/json

{ "id": 123 }
```

And key generation with `POST /api/user/keys/generate` (reads `res.keyData` and one-time `res.rawApiKey`). Fixed in commit `3e36ae9`.

## 4. Enable the Production MCP Endpoint

Ensure `DKP_MCP_ENABLED=true` is set in your deployment environment (if unset, `/api/mcp` returns `HTTP 404` by design). On Cloud Run, always use `--update-env-vars` rather than `--set-env-vars`:

```bash
gcloud run services update devkernelpulse --region europe-west4 --update-env-vars DKP_MCP_ENABLED=true
```

Verify with an unauthenticated `POST /api/mcp` — expect **`401`** (not `404`).

## 5. Database Schema Check (`dkp_api_keys`)

If upgrading an older Neon database created before `last_used_at` was tracked on `dkp_api_keys`, run:

```sql
ALTER TABLE dkp_api_keys
  ADD COLUMN IF NOT EXISTS last_used_at TIMESTAMPTZ NULL;
```

## 6. Security & Reliability Improvements Included

* Atomic monthly quota enforcement and fail-closed RPM limiting (`5a599b8`).
* Monthly `api_first_call` re-fire prevention and GraphRAG key-source tagging (`5a599b8`).
* `ws`, `glob`, `minimatch`, `tar`, and `node-forge` dependency overrides/patches (`cc93330`, `e9b09ca`).
* Auth-failure throttling and stdio NDJSON framing fixes (`cc93330`, `d59e8ea`).
* Hardened `dkp.mjs` URL, redirect, and dotenv checks (`d450f8e`).
