<script setup lang="ts">
useDkpSeo({
  title: 'Note Legali & Governance — DevKernelPulse v2.7.0',
  description: 'Documenti legali e governance di DevKernelPulse v2.7.0 Pure SQL Next: Privacy Policy GDPR, Cookie Policy e Termini di Servizio.',
  type: 'website',
  canonicalPath: '/legal'
})
</script>

<template>
  <DkpLayout
    title="Note Legali, Governance & Policy"
    subtitle="Privacy Policy GDPR, Cookie Policy, Termini di Servizio e Linee Guida (Kernel v2.7.0-PURE-SQL-NEXT)"
    :show-sidebar-ads="true"
  >
    <div class="bg-dkp-card/95 border border-dkp-border rounded-2xl p-6 sm:p-8 space-y-5 card-glow">
      <div class="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 font-mono text-xs font-bold">
        KERNEL v2.7.0-PURE-SQL-NEXT • COMPLIANCE &amp; GOVERNANCE
      </div>
      <h2 class="text-2xl font-extrabold text-white m-0">Documenti Legali Ufficiali</h2>
      <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
        <NuxtLink to="/legal/privacy" class="bg-[#050914] border border-slate-800 hover:border-cyan-400/60 rounded-xl p-5 no-underline transition-colors">
          <div class="font-bold text-white mb-1.5">🛡️ Privacy Policy (GDPR)</div>
          <p class="text-xs text-slate-300 m-0 leading-relaxed">Trattamento dati account, ruoli RBAC, newsletter Brevo e tutela della privacy.</p>
        </NuxtLink>
        <NuxtLink to="/legal/cookie-policy" class="bg-[#050914] border border-slate-800 hover:border-cyan-400/60 rounded-xl p-5 no-underline transition-colors">
          <div class="font-bold text-white mb-1.5">🍪 Cookie Policy</div>
          <p class="text-xs text-slate-300 m-0 leading-relaxed">Cookie tecnici essenziali di sessione, preferenze locali e filosofia zero-profilazione.</p>
        </NuxtLink>
        <NuxtLink to="/legal/terms" class="bg-[#050914] border border-slate-800 hover:border-cyan-400/60 rounded-xl p-5 no-underline transition-colors">
          <div class="font-bold text-white mb-1.5">⚖️ Termini di Servizio</div>
          <p class="text-xs text-slate-300 m-0 leading-relaxed">Condizioni di utilizzo, copyright proprietario, API Gateway e tutela Sentinel AI.</p>
        </NuxtLink>
      </div>
    </div>
  </DkpLayout>
</template>
