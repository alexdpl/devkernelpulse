# DevKernelPulse v2.8.0-PURE-SQL-NEXT — CLI Automation, TypeScript SDK & Sub-Agents

- **CLI Engine:** `cli/dkp.mjs` (`pnpm dkp <status | scan | notarize>`)
- **Official SDK:** `@devkernelpulse/sdk` (`sdk/index.ts`)
- **Sub-Agent Registry:** `server/agents/registry.ts` (`context_pruner`, `guardian_bot`, `snippet_master`, `security_watch`, `pulse_curator`)
- **Deterministic Evals:** `tests/sentinel-evals.test.ts` (`pnpm evals`)

## 1. Utilizzo CLI (`pnpm dkp`)
```bash
export DKP_LIVE_API_KEY="dkp_live_..."
pnpm dkp status
pnpm dkp scan
pnpm dkp notarize docs/IP_DEFENSE_AND_ARCHITECTURE_V2.8.0.md --publish
```

## 2. Utilizzo Programmatico (`@devkernelpulse/sdk`)
```ts
import { createDkpClient } from "./sdk"
const dkp = createDkpClient({ apiKey: process.env.DKP_LIVE_API_KEY })
const scan = await dkp.runSentinelScan("ci-pipeline")
```
