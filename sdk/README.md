# @devkernelpulse/sdk (v2.8.1)

Official Zero-Dependency TypeScript/JavaScript SDK for [DevKernelPulse](https://devkernelpulse.org).

## Installazione
```bash
npm install @devkernelpulse/sdk@latest
```

## Utilizzo Rapido
Tutti i metodi restituiscono `Promise<{ ok: boolean, status: number, data: T }>`.

```ts
import { DKPClient, createDkpClient } from "@devkernelpulse/sdk"

const dkp = createDkpClient({ apiKey: process.env.DKP_LIVE_API_KEY })
const scan = await dkp.sentinel.scan({ code: "const x = 1", language: "typescript" })
if (scan.ok) console.log(scan.data)

const sweep = await dkp.runSentinelScan("ci-pipeline")
console.log(sweep.status, sweep.data)
```

## Moduli Esposti
- `sentinel`: `scan(...)`, `cronSweep(...)`
- `vault`: `notarize(...)`, `verify(hashOrId)`, `verifySafetyProof(hash)`, `getLedger(limit?)`
- `blog`: `publish(...)`, `getPost(slug)`
- `ai`: `chat({ model?, messages })` (risposta JSON `{ ok, status, data }`)
- `openui`: `generate(...)`, `notarizeProof(...)`, `bemyAgentWorkspace()`
- Metodi diretti: `verifyKey()`, `runSentinelScan(triggerSource?)`, `request(path, init?)`
- Deprecato: `submitSignal(...)` restituisce sempre `{ ok: false, status: 410 }` (usa `/blog` o `/nodes`).
