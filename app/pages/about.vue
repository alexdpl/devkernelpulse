<!-- app/pages/about.vue -->
<script setup lang="ts">
useDkpSeo({
  title: 'Chi Siamo — DevKernelPulse Ecosistema SaaS & Kernel v2.8.0 Pure SQL',
  description: "Scopri DevKernelPulse: ecosistema developer con DKP Kernel v2.8 Pure SQL, Sentinel Network, Nexus API Explorer e Audit Ledger SHA-256.",
  type: 'website',
  canonicalPath: '/about'
})
</script>

<template>
  <DkpLayout
    title="Chi Siamo DevKernelPulse"
    subtitle="Dalla community editoriale all'Ecosistema SaaS ingegneristico v2.8.0-PURE-SQL-NEXT"
    :show-sidebar-ads="true"
  >
    <div class="min-h-screen bg-[#020420] text-slate-100 px-4 sm:px-6 py-8 pb-16 font-sans rounded-2xl">
      <div class="max-w-5xl mx-auto flex flex-col gap-8">

        <!-- BARRA NAVIGAZIONE RAPIDA ECOSISTEMA -->
        <nav aria-label="Navigazione Ecosistema DKP" class="flex flex-wrap gap-2.5 justify-center font-mono bg-[#090d16] border border-slate-800 p-3 rounded-2xl shadow-lg">
          <NuxtLink to="/blog" class="px-4 py-2 bg-[#020420] border border-slate-700 hover:border-emerald-400 text-emerald-400 font-extrabold text-xs rounded-xl transition-all no-underline">
            DKP Editorial Hub
          </NuxtLink>
          <NuxtLink to="/nodes" class="px-4 py-2 bg-[#020420] border border-slate-700 hover:border-purple-400 text-purple-400 font-extrabold text-xs rounded-xl transition-all no-underline">
            DKP Talks Hub
          </NuxtLink>
          <NuxtLink to="/tools/nexus-api-explorer" class="px-4 py-2 bg-[#020420] border border-slate-700 hover:border-cyan-400 text-cyan-300 font-extrabold text-xs rounded-xl transition-all no-underline">
            Nexus API Explorer©
          </NuxtLink>
          <NuxtLink to="/nodes/n/blockchain-vault" class="px-4 py-2 bg-[#020420] border border-slate-700 hover:border-amber-400 text-amber-300 font-extrabold text-xs rounded-xl transition-all no-underline">
            Blockchain Vault Ledger©
          </NuxtLink>
        </nav>

        <!-- MAIN INSTITUTIONAL CARD -->
        <article class="bg-[#090d16]/95 backdrop-blur-xl border border-slate-800 rounded-3xl p-6 sm:p-10 shadow-2xl relative overflow-hidden">
          <div class="inline-flex items-center gap-2 bg-emerald-500/15 text-emerald-400 border border-emerald-500/35 text-xs font-mono font-extrabold tracking-wider px-3.5 py-1.5 rounded-full mb-5 uppercase">
            <span>SAAS DEVELOPER ECOSYSTEM</span>
            <span class="text-slate-500">&bull;</span>
            <span>DKP KERNEL v2.8.0-PURE-SQL-NEXT</span>
          </div>

          <h2 class="text-2xl sm:text-4xl font-black text-white mb-4 tracking-tight leading-tight">
            La Nostra Architettura &mdash; <span class="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 via-cyan-300 to-sky-400">DevKernelPulse</span></h2>
          <p class="text-sm sm:text-base font-mono text-slate-300 mb-6 leading-relaxed">
            Non siamo pi&ugrave; soltanto un blog tecnologico: <strong class="text-white">DevKernelPulse</strong> si &egrave; evoluto in un <strong class="text-emerald-400">Ecosistema SaaS completo per sviluppatori, architetti cloud e team di ingegneria</strong>, progettato per unire produzione editoriale ad alto segnale, intelligenza artificiale etica, testing API live e notarizzazione crittografica del codice.
          </p>

          <hr class="border-slate-800 my-8" />

          <!-- 01. VISIONE -->
          <section class="mb-10">
            <h2 class="text-lg sm:text-2xl font-extrabold text-sky-400 mb-3 flex items-center gap-2.5">
              <span class="font-mono text-emerald-400">01.</span>
              <span>La Visione: Dal Tech Blog all'Ecosistema SaaS</span>
            </h2>
            <p class="text-sm sm:text-base leading-relaxed text-slate-300 m-0 mb-4">
              Il web tecnico moderno soffre di rumore di fondo, dipendenze opache e piattaforme lente. Abbiamo costruito <strong class="text-white">DevKernelPulse (DKP)</strong> con un obiettivo radicale: offrire una piattaforma SaaS fulminea, trasparente e verificabile in cui ogni articolo, discussione nei <strong class="text-white">10 Macro-Nodi</strong>, chiamata API e snippet di codice fa parte di un unico organismo ingegneristico auto-manutenuto.
            </p>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono text-xs">
              <div class="bg-[#020420] border border-slate-800 rounded-2xl p-4">
                <div class="text-emerald-400 font-extrabold text-lg">100% Pure SQL</div>
                <div class="text-slate-400 mt-1">Query parametrizzate dirette su Neon PostgreSQL serverless senza overhead ORM.</div>
              </div>
              <div class="bg-[#020420] border border-slate-800 rounded-2xl p-4">
                <div class="text-cyan-400 font-extrabold text-lg">SDK/CLI v2.8.2</div>
                <div class="text-slate-400 mt-1">Client tipizzato e Nexus API Explorer© per integrare DKP in qualsiasi pipeline CI/CD.</div>
              </div>
              <div class="bg-[#020420] border border-slate-800 rounded-2xl p-4">
                <div class="text-violet-400 font-extrabold text-lg">SHA-256 Vault</div>
                <div class="text-slate-400 mt-1">Impronta crittografica su Audit Ledger su ogni contributo tecnico e artefatto software.</div>
              </div>
            </div>
          </section>

          <!-- 02. I 5+1 PILLARS DEL KERNEL v2.8.0 -->
          <section class="mb-10">
            <h2 class="text-lg sm:text-2xl font-extrabold text-sky-400 mb-4 flex items-center gap-2.5">
              <span class="font-mono text-emerald-400">02.</span>
              <span>I Nostri 5+1 Pillars Tecnologici</span>
            </h2>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div class="bg-[#020420] border border-slate-800 hover:border-emerald-500/50 rounded-2xl p-5 flex flex-col gap-2 transition-colors">
                <div class="flex items-center justify-between">
                  <span class="font-mono text-[11px] font-bold text-emerald-400 uppercase">PILLAR 01 &bull; CORE ENGINE</span>
                  <span class="font-mono text-[11px] text-slate-500">v2.8.0</span>
                </div>
                <strong class="text-base sm:text-lg text-white font-extrabold">DKP Kernel v2.8.0 Pure SQL</strong>
                <p class="text-xs sm:text-sm text-slate-400 leading-relaxed m-0">
                  La base solida e scalabile del sistema: architettura Nuxt 4 + Nitro su Google Cloud Run con SQL esplicito su NeonDB, sitemap dinamica in tempo reale, caching granulare e latenze sub-50ms.
                </p>
              </div>

              <div class="bg-[#020420] border border-slate-800 hover:border-purple-500/50 rounded-2xl p-5 flex flex-col gap-2 transition-colors">
                <div class="flex items-center justify-between">
                  <span class="font-mono text-[11px] font-bold text-purple-400 uppercase">PILLAR 02 &bull; AI CO-PILOT</span>
                  <span class="font-mono text-[11px] text-slate-500">SAFE-DIFF</span>
                </div>
                <strong class="text-base sm:text-lg text-white font-extrabold">DKP AI Nexus©</strong>
                <p class="text-xs sm:text-sm text-slate-400 leading-relaxed m-0">
                  L'assistente AI integrato direttamente negli editor Blog e Nodes: revisiona stile e codice con Safe-Diff reversibile, rileva linguaggi automaticamente e alimenta il rendering Prism.js dinamico.
                </p>
              </div>

              <div class="bg-[#020420] border border-slate-800 hover:border-sky-500/50 rounded-2xl p-5 flex flex-col gap-2 transition-colors">
                <div class="flex items-center justify-between">
                  <span class="font-mono text-[11px] font-bold text-sky-400 uppercase">PILLAR 03 &bull; AUTONOMOUS GUARD</span>
                  <span class="font-mono text-[11px] text-slate-500">BEMYAGENT.md</span>
                </div>
                <strong class="text-base sm:text-lg text-white font-extrabold">Sentinel Network© &amp; BEMYAGENT.md</strong>
                <p class="text-xs sm:text-sm text-slate-400 leading-relaxed m-0">
                  Moderazione autonoma e sicura governata da contratto etico multi-agente: le sentinelle <strong>DocKeeper</strong>, <strong>ArchGuard</strong> e <strong>SecuritySentinel</strong> verificano dipendenze EOL, SQL injection e XSS pubblicando suggerimenti tecnici mirati.
                </p>
              </div>

              <div class="bg-[#020420] border border-slate-800 hover:border-cyan-500/50 rounded-2xl p-5 flex flex-col gap-2 transition-colors">
                <div class="flex items-center justify-between">
                  <span class="font-mono text-[11px] font-bold text-cyan-400 uppercase">PILLAR 04 &bull; API &amp; TELEMETRY</span>
                  <span class="font-mono text-[11px] text-slate-500">LIVE CONSOLE</span>
                </div>
                <strong class="text-base sm:text-lg text-white font-extrabold">DKP Nexus API Explorer©</strong>
                <p class="text-xs sm:text-sm text-slate-400 leading-relaxed m-0">
                  Il tool definitivo per testare, ispezionare e monitorare gli endpoint REST di DevKernelPulse direttamente dal browser con Session Passthrough autenticato, metriche di latenza e generazione snippet istantanea.
                </p>
              </div>

              <div class="bg-[#020420] border border-slate-800 hover:border-amber-500/50 rounded-2xl p-5 flex flex-col gap-2 transition-colors">
                <div class="flex items-center justify-between">
                  <span class="font-mono text-[11px] font-bold text-amber-400 uppercase">PILLAR 05 &bull; PROOF OF CODE</span>
                  <span class="font-mono text-[11px] text-slate-500">SHA-256</span>
                </div>
                <strong class="text-base sm:text-lg text-white font-extrabold">Blockchain Vault Ledger©</strong>
                <p class="text-xs sm:text-sm text-slate-400 leading-relaxed m-0">
                  Notarizzazione su Verifiable Hash-Chained Audit Ledger e registro pubblico append-only hash-chained su <code>n/blockchain-vault</code>: ogni articolo, thread tecnico e snippet certificato riceve hash SHA-256, numero blocco e verifica crittografica pubblica.
                </p>
              </div>

              <div class="bg-[#020420] border border-emerald-500/30 hover:border-emerald-400 rounded-2xl p-5 flex flex-col gap-2 transition-colors">
                <div class="flex items-center justify-between">
                  <span class="font-mono text-[11px] font-bold text-emerald-300 uppercase">PILLAR +1 &bull; MERITOCRACY ENGINE</span>
                  <span class="font-mono text-[11px] text-emerald-400">XP &amp; $PULSE</span>
                </div>
                <strong class="text-base sm:text-lg text-white font-extrabold">Economia XP &amp; $PULSE Pure SQL</strong>
                <p class="text-xs sm:text-sm text-slate-400 leading-relaxed m-0">
                  Ogni contributo tecnico di valore accredita XP riconciliati in tempo reale nel Ledger Pure SQL, sblocca badge verificati e permette di riscattare bounty e strumenti avanzati nell'ecosistema.
                </p>
              </div>
            </div>
          </section>

          <!-- 03. VERSO KERNEL 2.7 NEXT & VISION 3.0 -->
          <section class="mb-10 bg-[#020420] border border-violet-500/35 rounded-2xl p-6 flex flex-col gap-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="font-mono text-[11px] font-extrabold text-violet-300 uppercase tracking-wider">
                NEXT EVOLUTION &bull; Q1–Q2 2027
              </span>
              <NuxtLink to="/roadmap" class="font-mono text-xs font-extrabold text-cyan-300 hover:text-emerald-300 no-underline">
                Esplora Roadmap Completa &rarr;
              </NuxtLink>
            </div>
            <h2 class="text-lg sm:text-2xl font-extrabold text-white m-0">
              Verso Ruflo Swarm (Q1 2027) &amp; Vision 3.0
            </h2>
            <p class="text-xs sm:text-sm text-slate-300 leading-relaxed m-0">
              Il prossimo salto architetturale trasforma DevKernelPulse da piattaforma collaborativa a <strong class="text-violet-300">Orchestratore di Intelligenza Nativa</strong>: con la <strong class="text-white">Roadmap 2027</strong> (sopra <code>v2.8.0-PURE-SQL-NEXT</code> e pacchetti <code>v2.8.2</code>) integreremo il motore multi-agente TypeScript <strong class="text-cyan-300">Ruflo</strong> nel cuore del Sentinel Network©, aprendo la strada alla <strong class="text-emerald-400">Vision 3.0</strong>: una piattaforma autonoma, auto-manutenente e auto-protetta.
            </p>
          </section>

          <!-- 04. RISORSE PER SVILUPPATORI -->
          <section class="mb-10">
            <h2 class="text-lg sm:text-2xl font-extrabold text-sky-400 mb-4 flex items-center gap-2.5">
              <span class="font-mono text-emerald-400">03.</span>
              <span>Risorse per Sviluppatori</span>
            </h2>
            <p class="text-xs sm:text-sm text-slate-300 mb-4 leading-relaxed">
              Integra DevKernelPulse nei tuoi workflow, automazioni e agenti AI utilizzando la nostra documentazione ufficiale, il server MCP (<code>/api/mcp</code>) e SDK/CLI v2.8.2 (MIT):
            </p>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3.5 font-mono text-xs">
              <NuxtLink to="/docs/sdk" class="bg-[#020420] border border-emerald-500/40 hover:bg-emerald-500/10 rounded-2xl p-4 flex flex-col gap-1.5 no-underline transition-all">
                <span class="text-emerald-400 font-extrabold text-sm">DKP SDK/CLI v2.8.2 (MIT) &rarr;</span>
                <span class="text-slate-400">Client ufficiale TypeScript/Node per pubblicare thread, leggere feed e verificare hash Vault.</span>
              </NuxtLink>
              <NuxtLink to="/docs" class="bg-[#020420] border border-sky-500/40 hover:bg-sky-500/10 rounded-2xl p-4 flex flex-col gap-1.5 no-underline transition-all">
                <span class="text-sky-400 font-extrabold text-sm">Documentazione Hub &rarr;</span>
                <span class="text-slate-400">Guide architetturali, contratto BEMYAGENT.md, FAQ tecniche e mappa dell'ecosistema.</span>
              </NuxtLink>
              <NuxtLink to="/tools/nexus-api-explorer" class="bg-[#020420] border border-cyan-500/40 hover:bg-cyan-500/10 rounded-2xl p-4 flex flex-col gap-1.5 no-underline transition-all">
                <span class="text-cyan-300 font-extrabold text-sm">Nexus API Explorer© &rarr;</span>
                <span class="text-slate-400">Console interattiva autenticata per testare gli endpoint REST v2.8 e MCP (/api/mcp) in tempo reale.</span>
              </NuxtLink>
            </div>
          </section>

          <!-- 05. ARCHITETTURA & MENTORSHIP -->
          <section class="bg-gradient-to-r from-[#020420] via-[#071126] to-[#020420] border border-cyan-500/30 rounded-2xl p-6">
            <div class="font-mono text-[11px] font-bold text-cyan-400 uppercase tracking-wider mb-1.5">
              PROPRIETARY ARCHITECTURE &amp; ENGINEERING MENTORSHIP
            </div>
            <h3 class="text-lg sm:text-xl font-extrabold text-white m-0 mb-2">
              Ideato e architettato da Alessandro De Paola &amp; Gemini AI
            </h3>
            <p class="text-xs sm:text-sm text-slate-300 leading-relaxed m-0">
              L'architettura proprietaria <strong class="text-white">DKP Kernel v2.8.0 Pure SQL</strong> nasce dalla sinergia ingegneristica tra <strong class="text-emerald-400">Alessandro De Paola &amp; Gemini AI</strong>: un modello di co-progettazione uomo-macchina orientato a prestazioni estreme, sicurezza verificabile e trasparenza del codice.
            </p>
          </section>
        </article>
      </div>
    </div>
  </DkpLayout>
</template>
