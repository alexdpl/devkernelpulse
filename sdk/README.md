# @devkernelpulse/sdk (v2.8.0-PURE-SQL-NEXT)

Official Zero-Dependency TypeScript/JavaScript SDK for [DevKernelPulse](https://devkernelpulse.org).

## Installazione
```bash
npm install @devkernelpulse/sdk@latest
```

## Utilizzo Rapido
```ts
import { DKPClient, createDkpClient } from "@devkernelpulse/sdk"

const dkp = createDkpClient({ apiKey: process.env.DKP_LIVE_API_KEY })
const scan = await dkp.runSentinelScan("ci-pipeline")
```
