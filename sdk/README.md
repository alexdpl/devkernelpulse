# @devkernelpulse/sdk (v1.2.0)

Official TypeScript / ESM SDK for **DevKernelPulse (DKP Kernel v2.6-PURE-SQL)** - programmatic access to **Nexus API Explorer**, **Sentinel SAST/AI & Monitor**, **OpenUI Streaming Studio**, **SHA-256 Proof-of-Safety Vault**, **AI Nexus**, and **Blog APIs**.

- **Interactive Playground**: https://devkernelpulse.org/tools/nexus-api-explorer
- **API Reference**: https://devkernelpulse.org/docs/api
- **SDK Guide**: https://devkernelpulse.org/docs/sdk

## Installazione
```bash
npm install @devkernelpulse/sdk@1.2.0
pnpm add @devkernelpulse/sdk@1.2.0
yarn add @devkernelpulse/sdk@1.2.0
```

## Inizializzazione
```ts
import { DKPClient } from '@devkernelpulse/sdk';

const dkp = new DKPClient({
  apiKey: process.env.DKP_API_KEY!, // DKP_live_... o dkp_live_...
  environment: 'production'
});
```

## Panoramica Moduli (v1.2.0)
- **Nexus API Explorer** (`dkp.nexus`): `send()`, `generateOpenApi()`, `autoHeal()`, `monitorCheck()`, `watch()`, `getWorkspace()`, `saveWorkspace()` - Esecuzione richieste con pre-flight Sentinel, generazione OpenAPI 3.1 e monitoring continuo.
- **Sentinel** (`dkp.sentinel`): `scan()`, `scanCode()`, `auditContent()` - Audit statico SAST + AI su codice e contenuti.
- **OpenUI Studio** (`dkp.openui`): `generate()`, `notarizeProof()`, `bemyAgentWorkspace()` - Generazione UI Tailwind in streaming e Proof-of-Safety SHA-256.
- **Vault** (`dkp.vault`): `notarize()`, `verify()`, `verifySafetyProof()`, `getLedger()` - Notarizzazione e verifica prove SHA-256 su Pure SQL.
- **AI Nexus** (`dkp.ai`): `chat()` - Streaming AsyncGenerator sui modelli `dkp-coder`, `dkp-flash`, `dkp-pro`.
- **Blog** (`dkp.blog`): `getPost()`, `createPost()`, `publish()`, `getRelated()`, `incrementView()`.

## Esempi d'Uso
```ts
// 1. Nexus API Explorer + OpenAPI 3.1 + Auto-Healing
const probe = await dkp.nexus.send({
  method: 'GET',
  url: 'https://devkernelpulse.org/api/blog/posts',
  blockOnHighRisk: true
});
console.log('OpenAPI 3.1:', probe.openApiSpec);

// 2. Sentinel SAST + AI
const scan = await dkp.sentinel.scan({
  code: 'export const q = (id: string) => sql`SELECT * FROM users WHERE id = ${id}`',
  language: 'typescript',
  filename: 'users.repo.ts'
});

// 3. Notarizzare nel Vault SHA-256
const proof = await dkp.vault.notarize({
  title: 'DKP Kernel v2.6-PURE-SQL',
  content: '# Release Notes'
});
```

## Changelog
- **v1.2.0**: Aggiunto modulo `nexus` (`send`, `generateOpenApi`, `autoHeal`, `monitorCheck`, `watch`, `getWorkspace`, `saveWorkspace`) per Nexus API Explorer.
- **v1.1.0**: Aggiunto modulo `openui`, potenziato `sentinel` e aggiunti `vault.verifySafetyProof()` / `vault.getLedger()`.
- **v1.0.0**: Release iniziale (`ai`, `blog`, `vault`, `sentinel`).