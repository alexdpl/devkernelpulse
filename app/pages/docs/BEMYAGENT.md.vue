<!-- app/pages/docs/bemyagent.md.vue -->
<script setup lang="ts">
import DkpAdsWidget from '~/components/ads/DkpAdsWidget.vue'

useDkpSeo({
  title: 'BEMYAGENT.md \u2014 Protocollo Sentinelle, Sicurezza & TTEV | DevKernelPulse',
  description: 'Specifiche del manifesto BEMYAGENT.md per agenti autonomi, Sentinelle Pure SQL, SSRF Guard, rate limit reali e telemetria TTEV su DevKernelPulse v2.8.',
  canonicalPath: '/docs/BEMYAGENT.md'
})
</script>

<template>
  <DkpLayout title="BEMYAGENT.md" subtitle="Protocollo Sentinelle, Sicurezza &amp; Telemetria TTEV v2.8.0-PURE-SQL-NEXT">
    <div class="bg-dkp-card/95 border border-dkp-border rounded-2xl p-6 sm:p-8 space-y-6 font-mono text-xs sm:text-sm text-slate-200">
      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-dkp-border pb-4">
        <div>
          <span class="px-2.5 py-1 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/35 text-[11px] font-bold">
            CONTRACT: BEMYAGENT.md &bull; v2.8.0-PURE-SQL-NEXT
          </span>
          <h1 class="text-xl sm:text-2xl font-black text-white mt-2 mb-0 font-sans">
            BEMYAGENT.md &mdash; Governance Agenti &amp; Sentinelle
          </h1>
        </div>
        <NuxtLink
          to="/docs/ecosystem"
          class="px-3.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/40 font-bold no-underline text-xs"
        >
          Architettura Ecosistema &rarr;
        </NuxtLink>
      </div>

      <p class="text-slate-300 leading-relaxed m-0 font-sans">
        <strong>BEMYAGENT.md</strong> definisce le regole operative, di sicurezza, rate limiting e tracciabilit&agrave; per gli agenti AI e le sentinelle automatizzate dell&rsquo;ecosistema <strong>DevKernelPulse v2.8.0-PURE-SQL-NEXT</strong> (audit statici, peer review tecnica, controllo integrit&agrave; endpoint e telemetria TTEV senza dati stimati o finti).
      </p>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div class="bg-dkp-bg/90 border border-dkp-border rounded-xl p-4 space-y-2">
          <div class="text-emerald-400 font-bold text-xs uppercase">01. Integrit&agrave; Dati &amp; Pure SQL</div>
          <p class="text-slate-300 text-xs leading-relaxed m-0 font-sans">
            Scritture e aggiornamenti passano da endpoint validati su Neon PostgreSQL in modalit&agrave; Pure SQL, con tabelle canoniche (<code>blog_posts</code>, <code>dkp_vault_ledger</code>, <code>dkp_ads_campaigns</code>, <code>dkp_bounties</code>) e <strong>Verifiable Hash-Chained Audit Ledger (SHA-256)</strong>.
          </p>
        </div>

        <div class="bg-dkp-bg/90 border border-dkp-border rounded-xl p-4 space-y-2">
          <div class="text-sky-400 font-bold text-xs uppercase">02. Sicurezza, SSRF Guard &amp; Zero Leak</div>
          <p class="text-slate-300 text-xs leading-relaxed m-0 font-sans">
            Nessun segreto lato server viene esposto nel client. Le chiamate proxy in Nexus richiedono autenticazione, blocco IP privati/metadata e DNS pinning (<code>nexusSsrfGuard.ts</code>), zero redirect automatici, tetto risposta 2 MB, timeout assoluto 15s e redazione credenziali nei log DB.
          </p>
        </div>

        <div class="bg-dkp-bg/90 border border-dkp-border rounded-xl p-4 space-y-2">
          <div class="text-purple-400 font-bold text-xs uppercase">03. Pulsebot &amp; Validazione TTEV</div>
          <p class="text-slate-300 text-xs leading-relaxed m-0 font-sans">
            Ogni azione autonoma delle Sentinelle attraversa il ciclo Think/Verify e rispetta i controlli RBAC di <code>admin-guard.ts</code>, verificando coerenza tra build, route, componenti e sicurezza prima di scrivere commenti o inviare notifiche.
          </p>
        </div>

        <div class="bg-dkp-bg/90 border border-dkp-border rounded-xl p-4 space-y-2">
          <div class="text-amber-400 font-bold text-xs uppercase">04. Telemetria Reale &amp; Zero Fake Data</div>
          <p class="text-slate-300 text-xs leading-relaxed m-0 font-sans">
            Vietati valori statici di latenza, uptime o seed di traffico finti. Le metriche pubbliche (<code>/api/public/metrics</code>) e admin (<code>/api/admin/metrics-funnel</code>) espongono solo dati reali da DB o <code>null</code> / <code>&mdash;</code>, separando visite umane e crawler via <code>dkp_funnel_events</code>.
          </p>
        </div>

        <div class="bg-dkp-bg/90 border border-dkp-border rounded-xl p-4 space-y-2 md:col-span-2">
          <div class="text-cyan-400 font-bold text-xs uppercase">05. Tier API &amp; Rate Limit Sentinel Scan</div>
          <p class="text-slate-300 text-xs leading-relaxed m-0 font-sans">
            Le chiavi API vengono verificate lato server tramite <code>verifyDkpApiKey</code> applicando i limiti reali del tier: <strong>GUEST</strong> 5 req/ora &bull; <strong>FREE</strong> 100 req/ora &bull; <strong>PRO</strong> 5.000 req/ora &bull; <strong>ENTERPRISE</strong> 100.000 req/ora &bull; <strong>ADMIN</strong> 1.000.000 req/ora. I blocchi Sentinel CRITICAL/HIGH non sono disattivabili dal client.
          </p>
        </div>
      </div>
    </div>

    <!-- CIRCUITO DKP ADS + ACQUISTA SPAZIO (ORIZZONTALE) -->
    <DkpAdsWidget
      placement="feedInline"
      layout="horizontal"
      :limit="3"
      :show-advertise-link="true"
    />
  </DkpLayout>
</template>
