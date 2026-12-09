<script setup lang="ts">
useDkpSeo({
  title: 'Privacy Policy (GDPR) — DevKernelPulse v2.7.0',
  description: 'Informativa sulla Privacy di DevKernelPulse v2.7.0 Pure SQL Next: trattamento dati account, ruoli RBAC, newsletter e diritti GDPR.',
  type: 'website',
  canonicalPath: '/legal/privacy'
})
</script>

<template>
  <DkpLayout
    title="Privacy Policy"
    subtitle="Informativa sul trattamento dei dati personali (GDPR — Kernel v2.7.0)"
    :show-sidebar-ads="true"
  >
    <div class="min-h-screen bg-[#020420] text-slate-100 px-4 sm:px-6 py-10 pb-20 font-sans">
      <div class="max-w-5xl mx-auto flex flex-col gap-8">

        <!-- BARRA 4 PILASTRI ECOSISTEMA DKP v2.7 -->
        <nav aria-label="Navigazione Ecosistema DKP" class="flex flex-wrap gap-2.5 justify-center font-mono bg-[#090d16] border border-slate-800 p-3 rounded-2xl shadow-lg">
          <NuxtLink to="/news" class="px-4 py-2 bg-[#020420] border border-slate-700 hover:border-emerald-400 text-emerald-400 font-extrabold text-xs rounded-xl transition-all no-underline">
            DKP Tech Feed
          </NuxtLink>
          <NuxtLink to="/nodes" class="px-4 py-2 bg-[#020420] border border-slate-700 hover:border-purple-400 text-purple-400 font-extrabold text-xs rounded-xl transition-all no-underline">
            DKP Talks Hub
          </NuxtLink>
          <NuxtLink to="/tools" class="px-4 py-2 bg-[#020420] border border-slate-700 hover:border-sky-400 text-sky-400 font-extrabold text-xs rounded-xl transition-all no-underline">
            Developer Tools
          </NuxtLink>
          <NuxtLink to="/blog" class="px-4 py-2 bg-[#020420] border border-slate-700 hover:border-emerald-400 text-emerald-300 font-extrabold text-xs rounded-xl transition-all no-underline">
            ✍️ DKP Editorial Hub
          </NuxtLink>
        </nav>

        <!-- MAIN LEGAL CARD -->
        <article class="bg-[#090d16]/90 backdrop-blur-xl border border-slate-800 rounded-3xl p-6 sm:p-10 shadow-2xl relative overflow-hidden">
          <div class="absolute top-0 right-0 w-96 h-96 bg-sky-500/5 blur-[120px] rounded-full pointer-events-none"></div>

          <header class="border-b border-slate-800 pb-6 mb-8">
            <div class="inline-flex items-center gap-2 bg-sky-500/15 text-sky-400 border border-sky-500/35 text-xs font-mono font-extrabold tracking-wider px-3.5 py-1.5 rounded-full mb-4 uppercase">
              <span>DATA PROTECTION &amp; GDPR</span>
              <span class="text-slate-500">&bull;</span>
              <span>v2.7.0-PURE-SQL-NEXT</span>
            </div>

            <h1 class="text-3xl sm:text-5xl font-black text-white mb-3 tracking-tight leading-tight">
              Informativa sulla <span class="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-sky-400">Privacy &amp; Protezione Dati</span>
            </h1>
            <p class="text-xs sm:text-sm font-mono text-slate-400 m-0">
              Conforme al Regolamento (UE) 2016/679 (GDPR) &amp; DKP Zero-Trust Core | Aggiornamento: Dicembre 2026 (v2.7.0-PURE-SQL-NEXT)
            </p>
          </header>

          <div class="flex flex-col gap-8 text-slate-300 text-sm sm:text-base leading-relaxed">
            <section>
              <h2 class="text-lg sm:text-xl font-extrabold text-sky-400 mb-3 flex items-center gap-2">
                <span>01.</span>
                <span>Titolare del Trattamento &amp; Principio di Minimizzazione</span>
              </h2>
              <p class="mb-3">
                Il Titolare del trattamento dei dati personali raccolti tramite l'ecosistema <strong class="text-white">DevKernelPulse (DKP)</strong> &egrave; il team fondatore del progetto (<strong class="text-white">Alessandro De Paola</strong> &mdash; contatto diretto tramite repository ufficiale GitHub o canali di supporto della piattaforma).
              </p>
              <p class="m-0">
                In conformit&agrave; all'Art. 5 del GDPR, DKP applica il principio di <strong class="text-emerald-400">minimizzazione dei dati</strong>: raccogliamo esclusivamente le informazioni strettamente indispensabili per erogare l'autenticazione, il controllo accessi RBAC, il metering delle API, la gamification XP, l'invio volontario della newsletter e la sicurezza dell'infrastruttura.
              </p>
            </section>

            <section>
              <h2 class="text-lg sm:text-xl font-extrabold text-sky-400 mb-3 flex items-center gap-2">
                <span>02.</span>
                <span>Tipologia di Dati Trattati e Finalit&agrave;</span>
              </h2>
              <ul class="flex flex-col gap-3 p-0 list-none">
                <li class="relative pl-6">
                  <span class="absolute left-0 text-emerald-400 font-bold">&bull;</span>
                  <strong class="text-white">Dati di Account, Credenziali &amp; Ruoli RBAC:</strong> Username, indirizzo email, ruolo operativo (<code class="bg-[#020420] text-emerald-400 px-1.5 py-0.5 rounded font-mono text-xs">USER</code>, <code class="bg-[#020420] text-emerald-400 px-1.5 py-0.5 rounded font-mono text-xs">BUILDER</code>, <code class="bg-[#020420] text-emerald-400 px-1.5 py-0.5 rounded font-mono text-xs">REDAZIONE</code>, <code class="bg-[#020420] text-emerald-400 px-1.5 py-0.5 rounded font-mono text-xs">MODERATORE</code>, <code class="bg-[#020420] text-emerald-400 px-1.5 py-0.5 rounded font-mono text-xs">CURATOR</code>, <code class="bg-[#020420] text-emerald-400 px-1.5 py-0.5 rounded font-mono text-xs">AUDITOR</code>, <code class="bg-[#020420] text-emerald-400 px-1.5 py-0.5 rounded font-mono text-xs">SUPERADMIN</code>) e hash crittografico <code class="bg-[#020420] text-sky-400 px-1.5 py-0.5 rounded font-mono text-xs">scrypt</code> della password (mai salvata in chiaro).
                </li>
                <li class="relative pl-6">
                  <span class="absolute left-0 text-emerald-400 font-bold">&bull;</span>
                  <strong class="text-white">Newsletter &amp; Comunicazioni Tecniche:</strong> Indirizzo email conferito volontariamente tramite il widget Newsletter del sito, trattato su base consensuale (Art. 6, par. 1, lett. a GDPR) tramite infrastruttura SMTP/API <strong class="text-white">Brevo</strong> con possibilit&agrave; di revoca immediata in ogni email.
                </li>
                <li class="relative pl-6">
                  <span class="absolute left-0 text-emerald-400 font-bold">&bull;</span>
                  <strong class="text-white">Dati OAuth Social Login:</strong> Identificativi univoci e indirizzo email pubblico forniti da GitHub, Google, GitLab, Bitbucket o Stack Overflow esclusivamente su esplicita autorizzazione dell'utente in fase di accesso.
                </li>
                <li class="relative pl-6">
                  <span class="absolute left-0 text-emerald-400 font-bold">&bull;</span>
                  <strong class="text-white">Contenuti Pubblici &amp; Proof of Code Vault:</strong> Articoli pubblicati nell'Editorial Hub, nodi/commenti nel Talks Hub e impronte crittografiche (<code class="bg-[#020420] text-sky-400 px-1.5 py-0.5 rounded font-mono text-xs">SHA-256</code>) notarizzate nel Vault.
                </li>
                <li class="relative pl-6">
                  <span class="absolute left-0 text-emerald-400 font-bold">&bull;</span>
                  <strong class="text-white">Chiavi API &amp; Telemetria Metering Pure SQL:</strong> Hash crittografico delle chiavi API (<code class="bg-[#020420] text-sky-400 px-1.5 py-0.5 rounded font-mono text-xs">key_hash</code>), conteggio delle richieste mensili e log tecnici di sicurezza elaborati da <strong class="text-white">Pulse Sentinel AI v2.7.0</strong> per prevenire abusi, DDoS o intrusioni (legittimo interesse ex Art. 6, par. 1, lett. f GDPR).
                </li>
              </ul>
            </section>

            <section>
              <h2 class="text-lg sm:text-xl font-extrabold text-sky-400 mb-3 flex items-center gap-2">
                <span>03.</span>
                <span>Gestione Cookie Tecnici &amp; Sessioni (`dkp_session`)</span>
              </h2>
              <p class="mb-4">
                DevKernelPulse <strong class="text-emerald-400">non utilizza cookie di profilazione, pixel pubblicitari o tracker di terze parti</strong>. Per il funzionamento tecnico dell'autenticazione utilizziamo cookie tecnici strettamente necessari (<code class="bg-[#020420] text-emerald-400 px-2 py-0.5 rounded font-mono text-xs font-bold">dkp_session</code>), esenti da consenso preventivo ai sensi delle Linee Guida del Garante Privacy:
              </p>

              <div class="overflow-x-auto bg-[#020420] border border-slate-800 rounded-2xl">
                <table class="w-full text-left border-collapse font-mono text-xs">
                  <thead>
                    <tr class="border-b border-slate-800 text-slate-400 bg-slate-900/40">
                      <th class="p-3.5">Nome Cookie</th>
                      <th class="p-3.5">Tipologia</th>
                      <th class="p-3.5">Attributi Sicurezza</th>
                      <th class="p-3.5">Finalit&agrave;</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-800/80 text-slate-300">
                    <tr>
                      <td class="p-3.5 text-emerald-400 font-bold">dkp_session</td>
                      <td class="p-3.5">Tecnico / Strettamente Necessario</td>
                      <td class="p-3.5 text-sky-400">HttpOnly; Secure; SameSite=Lax</td>
                      <td class="p-3.5 font-sans">Mantiene la sessione autenticata HMAC-SHA256 tra SSR Nitro e client Nuxt 4 proteggendo da attacchi XSS/CSRF.</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>

            <section>
              <h2 class="text-lg sm:text-xl font-extrabold text-sky-400 mb-3 flex items-center gap-2">
                <span>04.</span>
                <span>Infrastruttura Cloud, Sub-Responsabili &amp; Sicurezza</span>
              </h2>
              <ul class="flex flex-col gap-2.5 p-0 list-none">
                <li class="relative pl-6">
                  <span class="absolute left-0 text-emerald-400 font-bold">&bull;</span>
                  <strong class="text-white">Neon PostgreSQL (Pure SQL Next Storage):</strong> Database serverless ad alte prestazioni configurato con query parametrizzate native per prevenire SQL Injection.
                </li>
                <li class="relative pl-6">
                  <span class="absolute left-0 text-emerald-400 font-bold">&bull;</span>
                  <strong class="text-white">Google Cloud Platform (`europe-west4` &mdash; Paesi Bassi, UE):</strong> Hosting applicativo, bilanciamento del carico e protezione perimetrale Cloud Armor in territorio dell'Unione Europea.
                </li>
                <li class="relative pl-6">
                  <span class="absolute left-0 text-emerald-400 font-bold">&bull;</span>
                  <strong class="text-white">OpenRouter / DKP Trinity AI:</strong> I prompt inviati agli strumenti AI vengono instradati esclusivamente verso provider conformi alle policy di non-addestramento sui dati API.
                </li>
                <li class="relative pl-6">
                  <span class="absolute left-0 text-emerald-400 font-bold">&bull;</span>
                  <strong class="text-white">Brevo (Sendinblue SAS, UE):</strong> Erogazione email transazionali e digest newsletter con server situati nell'Unione Europea.
                </li>
              </ul>
            </section>

            <section>
              <h2 class="text-lg sm:text-xl font-extrabold text-sky-400 mb-3 flex items-center gap-2">
                <span>05.</span>
                <span>Tempi di Conservazione &amp; Diritti dell'Interessato (Art. 15-22 GDPR)</span>
              </h2>
              <div class="bg-[#020420] border border-slate-800 border-l-4 border-l-sky-400 rounded-2xl p-5 text-xs sm:text-sm text-slate-300">
                In qualsiasi momento puoi esercitare i diritti previsti dagli <strong class="text-white">Artt. 15&ndash;22 del GDPR</strong> (accesso ai dati, rettifica, cancellazione/diritto all'oblio, limitazione del trattamento e portabilit&agrave;) direttamente dalle impostazioni della tua <NuxtLink to="/user/dashboard" class="text-emerald-400 underline font-bold">Dashboard Utente</NuxtLink> oppure scrivendo tramite la pagina <NuxtLink to="/contact" class="text-sky-400 underline font-bold">Contatti &amp; Supporto</NuxtLink>.
              </div>
            </section>
          </div>
        </article>

        <div class="flex flex-wrap justify-between items-center gap-4 pt-4 border-t border-slate-800 font-mono text-xs">
          <NuxtLink to="/legal/terms" class="text-emerald-400 hover:text-sky-400 font-bold transition-colors no-underline">
            ⚖️ Leggi i Termini di Servizio &amp; Copyright &rarr;
          </NuxtLink>
          <NuxtLink to="/guidelines" class="text-purple-400 hover:text-emerald-400 font-bold transition-colors no-underline">
            Linee Guida della Community &rarr;
          </NuxtLink>
        </div>
      </div>
    </div>
  </DkpLayout>
</template>
