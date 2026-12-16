<script setup lang="ts">
useDkpSeo({
  title: 'Termini di Servizio, Condizioni Commerciali & Copyright — DevKernelPulse v2.8.0',
  description: 'Termini di servizio, condizioni di vendita, rinnovi, recesso/rimborsi e copyright di DevKernelPulse v2.8.0.',
  type: 'website',
  canonicalPath: '/legal/terms'
})
</script>

<template>
  <DkpLayout
    title="Termini di Servizio e Condizioni Commerciali"
    subtitle="Condizioni generali d'uso, piani API, abbonamenti, pagamenti e rimborsi di DevKernelPulse (v2.8.0)"
    :show-sidebar-ads="true"
  >
    <div class="min-h-screen bg-[#020420] text-slate-100 px-4 sm:px-6 py-10 pb-20 font-sans">
      <div class="max-w-5xl mx-auto flex flex-col gap-8">

        <article class="bg-[#090d16]/90 backdrop-blur-xl border border-slate-800 rounded-3xl p-6 sm:p-10 shadow-2xl relative overflow-hidden">
          <header class="border-b border-slate-800 pb-6 mb-8">
            <div class="inline-flex items-center gap-2 bg-emerald-500/15 text-emerald-400 border border-emerald-500/35 text-xs font-mono font-extrabold tracking-wider px-3.5 py-1.5 rounded-full mb-4 uppercase">
              <span>⚖️ LEGAL &amp; COMMERCIAL TERMS</span>
              <span class="text-slate-500">&bull;</span>
              <span>v2.8.0-PURE-SQL-NEXT</span>
            </div>

            <h1 class="text-3xl sm:text-5xl font-black text-white mb-3 tracking-tight leading-tight">
              Termini di Servizio &amp; <span class="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-sky-400">Condizioni Commerciali</span>
            </h1>
            <p class="text-xs sm:text-sm font-mono text-slate-400 m-0">
              Ultimo aggiornamento: Dicembre 2026 | Versione Ecosistema v2.8.0-PURE-SQL-NEXT
            </p>
          </header>

          <div class="flex flex-col gap-8 text-slate-300 text-sm sm:text-base leading-relaxed">
            <section id="fornitore">
              <h2 class="text-lg sm:text-xl font-extrabold text-sky-400 mb-3">
                Art. 1 &mdash; Identità del Titolare e Accettazione dei Termini
              </h2>
              <p class="mb-3">
                La piattaforma <strong class="text-white">DevKernelPulse</strong> (<code class="bg-[#020420] text-sky-400 px-1.5 py-0.5 rounded font-mono text-xs">https://devkernelpulse.org</code>) è sviluppata e gestita da <strong class="text-white">Alessandro De Paola</strong> &mdash; Torino (TO), Italia &mdash; Codice Fiscale <code class="bg-[#020420] text-emerald-300 px-1.5 py-0.5 rounded font-mono text-xs">DPLLSN76A03E020X</code> &mdash; Email di contatto e supporto commerciale: <a href="mailto:support@devkernelpulse.org" class="text-emerald-400 underline">support@devkernelpulse.org</a>.
              </p>
              <p class="m-0">
                Registrando un account, generando una chiave API o effettuando un acquisto nello Shop DKP, l'utente dichiara di aver letto e accettato integralmente i presenti Termini di Servizio e l'<NuxtLink to="/legal/privacy" class="text-cyan-300 underline">Informativa Privacy (GDPR)</NuxtLink>.
              </p>
            </section>

            <section id="piani-quote">
              <h2 class="text-lg sm:text-xl font-extrabold text-sky-400 mb-3">
                Art. 2 &mdash; Piano Gratuito, Piani API Mensili e Pacchetti Una Tantum
              </h2>
              <ul class="flex flex-col gap-2.5 p-0 list-none">
                <li class="relative pl-6">
                  <span class="absolute left-0 text-emerald-400 font-bold">&bull;</span>
                  <strong class="text-white">Piano Free (0 &euro;/mese):</strong> include fino a 1.000 richieste API/mese (rate limit 30 req/ora) senza necessità di carta di credito. La quota si azzera ogni 30 giorni.
                </li>
                <li class="relative pl-6">
                  <span class="absolute left-0 text-emerald-400 font-bold">&bull;</span>
                  <strong class="text-white">Abbonamenti SaaS Mensili (Sentinel Pro 19 &euro;/mese, OpenUI + BEMYAGENT 39 &euro;/mese, Enterprise 99 &euro;/mese):</strong> includono la rispettiva quota mensile di chiamate API e l'attivazione immediata sulla chiave <code class="bg-[#020420] text-sky-400 px-1.5 py-0.5 rounded font-mono text-xs">dkp_live_...</code> associata all'email dell'acquirente.
                </li>
                <li class="relative pl-6">
                  <span class="absolute left-0 text-emerald-400 font-bold">&bull;</span>
                  <strong class="text-white">Comportamento a quota esaurita:</strong> al raggiungimento del 100% della quota mensile, gli endpoint protetti restituiscono <code class="bg-[#020420] text-amber-300 px-1.5 py-0.5 rounded font-mono text-xs">HTTP 429</code> senza addebiti automatici extra. L'utente può attendere il rinnovo mensile oppure acquistare un Credit Pack una tantum o passare a un piano superiore.
                </li>
                <li class="relative pl-6">
                  <span class="absolute left-0 text-emerald-400 font-bold">&bull;</span>
                  <strong class="text-white">Pacchetti Una Tantum (XP Pack, Proof of Safety Credit Pack, Campagne Ads):</strong> non prevedono alcun rinnovo automatico. Gli XP e i crediti Vault non hanno scadenza; le campagne Ads restano attive fino al raggiungimento delle impressioni o dei click acquistati.
                </li>
              </ul>
            </section>

            <section id="pagamenti-rinnovi">
              <h2 class="text-lg sm:text-xl font-extrabold text-sky-400 mb-3">
                Art. 3 &mdash; Pagamenti, Prezzi, Ricevuta Fiscale, Rinnovo e Disdetta
              </h2>
              <ul class="flex flex-col gap-2.5 p-0 list-none">
                <li class="relative pl-6">
                  <span class="absolute left-0 text-emerald-400 font-bold">&bull;</span>
                  <strong class="text-white">Prezzi e Regime Fiscale:</strong> tutti i prezzi esposti nello Shop sono espressi in Euro (&euro;) e rappresentano l'importo totale finale da pagare, senza applicazione dell'IVA ai sensi della normativa vigente per attività svolta in regime non soggetto ad IVA (C.F. <code class="bg-[#020420] text-slate-200 px-1.5 py-0.5 rounded font-mono text-xs">DPLLSN76A03E020X</code>).
                </li>
                <li class="relative pl-6">
                  <span class="absolute left-0 text-emerald-400 font-bold">&bull;</span>
                  <strong class="text-white">Processori di Pagamento &amp; Ricevuta:</strong> le transazioni sono elaborate in modo sicuro tramite <strong class="text-white">Stripe</strong> o <strong class="text-white">PayPal</strong>. Subito dopo il pagamento l'utente riceve via email sia la ricevuta del processore sia la conferma d'ordine / ricevuta digitale di DevKernelPulse; per esigenze contabili è possibile richiedere quietanza intestata scrivendo a <a href="mailto:support@devkernelpulse.org" class="text-emerald-400 underline">support@devkernelpulse.org</a>.
                </li>
                <li class="relative pl-6">
                  <span class="absolute left-0 text-emerald-400 font-bold">&bull;</span>
                  <strong class="text-white">Rinnovo e Disdetta Abbonamenti:</strong> i piani con dicitura «/mese» si rinnovano automaticamente ogni 30 giorni allo stesso importo fino a disdetta. L'utente può disdire in qualsiasi momento con effetto dal ciclo successivo tramite la propria area riservata (<code class="bg-[#020420] text-sky-400 px-1.5 py-0.5 rounded font-mono text-xs">/user/dashboard</code>) oppure scrivendo a <a href="mailto:support@devkernelpulse.org" class="text-emerald-400 underline">support@devkernelpulse.org</a> almeno 24 ore prima della data di rinnovo, mantenendo l'accesso attivo fino al termine del periodo già pagato.
                </li>
              </ul>
            </section>

            <section id="recesso-rimborsi">
              <h2 class="text-lg sm:text-xl font-extrabold text-sky-400 mb-3">
                Art. 4 &mdash; Diritto di Recesso e Politica di Rimborso
              </h2>
              <p class="mb-3">
                Ai sensi dell'art. 52 e dell'art. 59, comma 1, lett. o) del Codice del Consumo (D.Lgs. 206/2005), per i contenuti e servizi digitali ad attivazione istantanea (chiavi API, XP accreditati, crediti Vault e campagne Ads avviate):
              </p>
              <ul class="flex flex-col gap-2.5 p-0 list-none">
                <li class="relative pl-6">
                  <span class="absolute left-0 text-emerald-400 font-bold">&bull;</span>
                  <strong class="text-white">Rimborso integrale entro 14 giorni:</strong> se il servizio acquistato non è stato ancora utilizzato (0 chiamate API effettuate sul piano Pro/Enterprise, 0 XP spesi, 0 crediti Vault consumati o campagna Ads non ancora avviata), l'utente ha diritto al rimborso totale entro 14 giorni dall'acquisto scrivendo a <a href="mailto:support@devkernelpulse.org" class="text-emerald-400 underline">support@devkernelpulse.org</a>. Il rimborso viene riaccreditato sullo stesso metodo di pagamento entro 5 giorni lavorativi.
                </li>
                <li class="relative pl-6">
                  <span class="absolute left-0 text-emerald-400 font-bold">&bull;</span>
                  <strong class="text-white">Garanzia erogazione Campagne Ads:</strong> qualora una campagna Ads non raggiunga il numero di impressioni o click acquistati nei tempi stimati, la campagna resta attiva gratuitamente fino al pieno completamento della quota oppure l'utente può richiedere il rimborso proporzionale della quota non erogata.
                </li>
              </ul>
            </section>

            <section>
              <h2 class="text-lg sm:text-xl font-extrabold text-sky-400 mb-3">
                Art. 5 &mdash; Proprietà Intellettuale, Contenuti Utente e Fair Use
              </h2>
              <p class="mb-3">
                Il codice proprietario, il motore Pure SQL Next, il design system e i moduli Sentinel Scan, OpenUI Studio e Proof of Code Vault sono di titolarità di DevKernelPulse. Gli utenti mantengono la piena paternità degli snippet, degli articoli e dei repository analizzati.
              </p>
              <p class="m-0">
                È vietato utilizzare le API per generare malware, effettuare scraping non autorizzato, eludere i rate limit o inviare payload malevoli (SQLi, XSS, Prompt Injection).
              </p>
            </section>

            <section class="bg-gradient-to-br from-rose-500/10 via-purple-500/10 to-[#020420] border border-rose-500/50 rounded-2xl p-6">
              <h2 class="text-base sm:text-lg font-black text-rose-400 mb-2.5 flex items-center gap-2 uppercase tracking-wide">
                <span>🛡️</span>
                <span>Art. 6 &mdash; Limitazione di Responsabilità &amp; Pulse Sentinel AI</span>
              </h2>
              <p class="text-xs sm:text-sm text-slate-200 leading-relaxed m-0">
                I report di sicurezza Sentinel Scan e i certificati crittografici SHA-256 del Proof of Code Vault costituiscono strumenti tecnici di supporto e audit automatizzato e non sostituiscono consulenze legali o atti notarili pubblici. Ogni richiesta API è protetta dal firewall euristico <strong class="text-purple-300">Pulse Sentinel AI v2.8.0</strong>.
              </p>
            </section>
          </div>
        </article>

        <div class="flex flex-wrap justify-between items-center gap-4 pt-4 border-t border-slate-800 font-mono text-xs">
          <NuxtLink to="/shop" class="text-emerald-400 hover:text-sky-400 font-bold transition-colors no-underline">
            &larr; Torna allo Shop DKP
          </NuxtLink>
          <NuxtLink to="/legal/privacy" class="text-sky-400 hover:text-emerald-400 font-bold transition-colors no-underline">
            Informativa Privacy (GDPR) &rarr;
          </NuxtLink>
        </div>
      </div>
    </div>
  </DkpLayout>
</template>