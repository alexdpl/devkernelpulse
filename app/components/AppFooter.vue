<!-- app/components/AppFooter.vue -->
<script setup lang="ts">
import { ref, onMounted } from 'vue'

const currentYear = ref('2026')

onMounted(() => {
  currentYear.value = new Date().getFullYear().toString()
})

const { getMainUrl } = useDomain()
const footerNewsletterEmail = ref('')
const footerNewsletterLoading = ref(false)
const footerNewsletterMsg = ref('')
const footerNewsletterError = ref(false)

const socialLinks = [
  { label: 'Instagram', href: 'https://www.instagram.com/il.turkino/', icon: '📸' },
  { label: 'Facebook', href: 'https://www.facebook.com/alessandro.depaola/', icon: '📘' },
  { label: 'LinkedIn', href: 'https://www.linkedin.com/in/alexdpl/', icon: '💼' },
  { label: 'GitHub', href: 'https://github.com/alexdpl/', icon: '🐙' },
  { label: 'Reddit', href: 'https://reddit.com/user/alexdpl', icon: '👽' },
  { label: 'X', href: 'https://x.com/alexdpl76', icon: '𝕏' }
]

async function submitFooterNewsletter() {
  const email = footerNewsletterEmail.value.trim()
  if (!email || footerNewsletterLoading.value) return
  footerNewsletterLoading.value = true
  footerNewsletterMsg.value = ''
  footerNewsletterError.value = false
  try {
    const res: any = await $fetch('/api/newsletter/subscribe', {
      method: 'POST',
      body: { email, source: 'FOOTER_WIDGET' }
    })
    footerNewsletterEmail.value = ''
    footerNewsletterMsg.value = res?.message || 'Iscrizione completata! Controlla la tua casella.'
  } catch (err: any) {
    footerNewsletterError.value = true
    footerNewsletterMsg.value = err?.data?.statusMessage || 'Inserisci un indirizzo email valido.'
  } finally {
    footerNewsletterLoading.value = false
  }
}
</script>

<template>
  <footer class="bg-[#020617] border-t border-emerald-500/40 text-slate-400 font-sans mt-24 pt-12">
    <!-- NEWSLETTER BAR ECOSISTEMA DKP -->
    <div class="max-w-7xl mx-auto px-6 mb-12">
      <div class="bg-gradient-to-r from-[#060d1f] via-[#0a142d] to-[#060d1f] border border-emerald-500/40 rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 shadow-[0_0_30px_rgba(16,185,129,0.1)]">
        <div class="space-y-1 max-w-xl">
          <div class="inline-flex items-center gap-2 text-[10px] font-mono font-extrabold uppercase tracking-widest text-emerald-400">
            <span>📬</span>
            <span>DKP WEEKLY KERNEL DIGEST • v2.8.0</span>
          </div>
          <h3 class="text-base sm:text-lg font-extrabold text-white m-0">
            Ricevi release Pure SQL, deep-dive architetturali e alert sicurezza
          </h3>
          <p class="text-xs text-slate-400 m-0">
            Zero spam, zero tracker di terze parti. Disiscrizione istantanea con un clic (GDPR compliant).
          </p>
        </div>

        <form @submit.prevent="submitFooterNewsletter" class="w-full lg:w-auto flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <input
            v-model="footerNewsletterEmail"
            type="email"
            required
            placeholder="dev@dominio.org"
            aria-label="Indirizzo email per newsletter"
            class="w-full sm:w-64 bg-[#020617] border border-slate-700 focus:border-emerald-400 text-white px-3.5 py-2.5 rounded-xl font-mono text-xs outline-none box-border"
          />
          <button
            type="submit"
            :disabled="footerNewsletterLoading || !footerNewsletterEmail.trim()"
            class="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-mono font-extrabold text-xs border-none cursor-pointer transition-colors whitespace-nowrap"
          >
            {{ footerNewsletterLoading ? 'Iscrizione...' : 'Iscriviti Gratis ⚡' }}
          </button>
        </form>
      </div>
      <p
        v-if="footerNewsletterMsg"
        :class="['mt-2 text-xs font-mono font-bold text-right m-0', footerNewsletterError ? 'text-rose-400' : 'text-emerald-400']"
      >
        {{ footerNewsletterMsg }}
      </p>
    </div>

    <div class="max-w-7xl mx-auto px-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10">
      <!-- SEZIONE 1: BRAND, SOCIAL & ECOSISTEMA -->
      <section aria-label="Brand ed Ecosistema" class="flex flex-col gap-4">
        <NuxtLink :to="getMainUrl('/')" class="flex items-center gap-2.5 group w-fit no-underline">
          <img
            src="/dkp-logo.svg"
            alt="DevKernelPulse v2.8 Pure SQL NEXT"
            class="w-8 h-8 object-contain rounded-lg shadow-[0_0_12px_rgba(16,185,129,0.4)] group-hover:scale-105 transition-transform"
          />
          <span class="text-white font-extrabold text-xl tracking-tight">
            DevKernel<span class="text-emerald-400">Pulse</span>
          </span>
        </NuxtLink>

        <p class="text-xs leading-relaxed text-slate-400 m-0">
          API di sicurezza Sentinel Scan, OpenUI Studio, Proof-of-Code Vault e gamification XP per developer, team DevOps e agenzie software.
        </p>

        <!-- PROFILI SOCIAL UFFICIALI -->
        <div class="flex flex-wrap items-center gap-2">
          <a
            v-for="soc in socialLinks"
            :key="soc.label"
            :href="soc.href"
            target="_blank"
            rel="noopener noreferrer"
            :aria-label="soc.label"
            class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#090d16] border border-slate-800 hover:border-emerald-400/60 text-slate-300 hover:text-emerald-300 font-mono text-[11px] font-bold no-underline transition-colors"
          >
            <span>{{ soc.icon }}</span>
            <span>{{ soc.label }}</span>
          </a>
        </div>

        <nav aria-label="Navigazione Ecosistema">
          <ul class="flex flex-col gap-2.5 list-none p-0 m-0">
            <li>
              <NuxtLink :to="getMainUrl('/docs/ecosystem')" external class="text-slate-300 hover:text-emerald-400 text-xs font-semibold flex items-center gap-2 transition-all hover:translate-x-1 no-underline">
                <span>📘</span> Ecosistema &amp; BEMYAGENT.md
              </NuxtLink>
            </li>
            <li>
              <NuxtLink :to="getMainUrl('/nodes')" external class="text-slate-300 hover:text-emerald-400 text-xs font-semibold flex items-center gap-2 transition-all hover:translate-x-1 no-underline">
                <span>💬</span> Node Talks Forum Hub
              </NuxtLink>
            </li>
            <li>
              <NuxtLink :to="getMainUrl('/nodes/n/blockchain-vault')" external class="text-emerald-400 hover:text-emerald-300 text-xs font-semibold flex items-center gap-2 transition-all hover:translate-x-1 no-underline">
                <span>🔐</span> Blockchain Vault Ledger
              </NuxtLink>
            </li>
            <li>
              <NuxtLink :to="getMainUrl('/jobs')" external class="text-slate-300 hover:text-emerald-400 text-xs font-semibold flex items-center gap-2 transition-all hover:translate-x-1 no-underline">
                <span>💼</span> Tech Jobs
              </NuxtLink>
            </li>
            <li>
              <NuxtLink :to="getMainUrl('/blog')" external class="text-slate-300 hover:text-emerald-400 text-xs font-semibold flex items-center gap-2 transition-all hover:translate-x-1 no-underline">
                <span>✍️</span> Blog Editorial Hub
              </NuxtLink>
            </li>
            <li>
              <NuxtLink :to="getMainUrl('/shop')" external class="text-amber-300 hover:text-amber-200 text-xs font-semibold flex items-center gap-2 transition-all hover:translate-x-1 no-underline">
                <span>💳</span> Piani Free, API, XP &amp; Ads Shop
              </NuxtLink>
            </li>
          </ul>
        </nav>
      </section>

      <!-- SEZIONE 2: DKP TOOLS SUITE -->
      <nav aria-label="DKP Tools Suite" class="flex flex-col gap-4">
        <h4 class="text-violet-300 text-xs font-mono font-extrabold tracking-widest uppercase m-0">
          🛠️ DKP TOOLS SUITE
        </h4>
        <ul class="flex flex-col gap-2.5 list-none p-0 m-0">
          <li>
            <NuxtLink :to="getMainUrl('/tools')" external class="text-slate-300 hover:text-violet-300 text-xs font-semibold flex items-center gap-2 transition-all hover:translate-x-1 no-underline">
              <span>🧰</span> Panoramica DKP Tools
            </NuxtLink>
          </li>
          <li>
            <NuxtLink :to="getMainUrl('/tools/sentinel-graphrag')" external class="text-emerald-300 hover:text-emerald-200 text-xs font-semibold flex items-center gap-2 transition-all hover:translate-x-1 no-underline">
              <span>🧠</span> Sentinel GraphRAG
            </NuxtLink>
          </li>
          <li>
            <NuxtLink :to="getMainUrl('/tools/nexus-api-explorer')" external class="text-cyan-300 hover:text-cyan-200 text-xs font-semibold flex items-center gap-2 transition-all hover:translate-x-1 no-underline">
              <span>⚡</span> Nexus API Explorer
            </NuxtLink>
          </li>
          <li>
            <NuxtLink :to="getMainUrl('/tools/sentinel-scan')" external class="text-violet-300 hover:text-violet-200 text-xs font-semibold flex items-center gap-2 transition-all hover:translate-x-1 no-underline">
              <span>🛡️</span> Sentinel Scan (SAST)
            </NuxtLink>
          </li>
          <li>
            <NuxtLink :to="getMainUrl('/tools/openui-studio')" external class="text-violet-300 hover:text-violet-200 text-xs font-semibold flex items-center gap-2 transition-all hover:translate-x-1 no-underline">
              <span>🎨</span> OpenUI Studio AI
            </NuxtLink>
          </li>
          <li>
            <NuxtLink :to="getMainUrl('/tools/ai-repo-scanner')" external class="text-slate-300 hover:text-violet-300 text-xs font-semibold flex items-center gap-2 transition-all hover:translate-x-1 no-underline">
              <span>🤖</span> Analizza Repository GitHub
            </NuxtLink>
          </li>
          <li>
            <NuxtLink :to="getMainUrl('/tools/proof-of-code')" external class="text-emerald-300 hover:text-emerald-200 text-xs font-semibold flex items-center gap-2 transition-all hover:translate-x-1 no-underline">
              <span>🔐</span> Proof of Code (Vault)
            </NuxtLink>
          </li>
          <li>
            <NuxtLink :to="getMainUrl('/tools/ai-scanner')" external class="text-slate-300 hover:text-violet-300 text-xs font-semibold flex items-center gap-2 transition-all hover:translate-x-1 no-underline">
              <span>🔍</span> AI Code Scanner
            </NuxtLink>
          </li>
          <li>
            <NuxtLink :to="getMainUrl('/tools/terminal')" external class="text-slate-300 hover:text-violet-300 text-xs font-semibold flex items-center gap-2 transition-all hover:translate-x-1 no-underline">
              <span>💻</span> Terminal Web Shell
            </NuxtLink>
          </li>
          <li>
            <NuxtLink :to="getMainUrl('/tools/cli-toolkit')" external class="text-slate-300 hover:text-violet-300 text-xs font-semibold flex items-center gap-2 transition-all hover:translate-x-1 no-underline">
              <span>⚡</span> DKP CLI Toolkit
            </NuxtLink>
          </li>
        </ul>
      </nav>

      <!-- SEZIONE 3: DEVELOPERS, API & GAMIFICATION -->
      <nav aria-label="Developers e API" class="flex flex-col gap-4">
        <h4 class="text-cyan-300 text-xs font-mono font-extrabold tracking-widest uppercase m-0">
          🔌 DEVELOPERS &amp; API
        </h4>
        <ul class="flex flex-col gap-2.5 list-none p-0 m-0">
          <li>
            <NuxtLink :to="getMainUrl('/user/dashboard?tab=api')" external class="text-cyan-300 hover:text-cyan-200 text-xs font-semibold flex items-center gap-2 transition-all hover:translate-x-1 no-underline">
              <span>🔑</span> DKP API Console
            </NuxtLink>
          </li>
          <li>
            <NuxtLink :to="getMainUrl('/docs/gamification')" external class="text-emerald-300 hover:text-emerald-200 text-xs font-semibold flex items-center gap-2 transition-all hover:translate-x-1 no-underline">
              <span>🏆</span> Gamification XP &amp; Riscatto
            </NuxtLink>
          </li>
          <li>
            <NuxtLink :to="getMainUrl('/quests')" external class="text-violet-300 hover:text-violet-200 text-xs font-semibold flex items-center gap-2 transition-all hover:translate-x-1 no-underline">
              <span>🎯</span> Quests &amp; Secret Sfide
            </NuxtLink>
          </li>
          <li>
            <NuxtLink :to="getMainUrl('/docs/api')" external class="text-slate-300 hover:text-cyan-300 text-xs font-semibold flex items-center gap-2 transition-all hover:translate-x-1 no-underline">
              <span>📖</span> Documentazione API v2.8
            </NuxtLink>
          </li>
          <li>
            <NuxtLink :to="getMainUrl('/docs/sdk')" external class="text-slate-300 hover:text-cyan-300 text-xs font-semibold flex items-center gap-2 transition-all hover:translate-x-1 no-underline">
              <span>⚙️</span> SDK &amp; Guida Integrazione
            </NuxtLink>
          </li>
          <li>
            <NuxtLink :to="getMainUrl('/docs/cli-automation')" external class="text-slate-300 hover:text-cyan-300 text-xs font-semibold flex items-center gap-2 transition-all hover:translate-x-1 no-underline">
              <span>🧬</span> DKP CLI &amp; Local Automation
            </NuxtLink>
          </li>
          <li>
            <NuxtLink :to="getMainUrl('/docs/faq')" external class="text-slate-300 hover:text-cyan-300 text-xs font-semibold flex items-center gap-2 transition-all hover:translate-x-1 no-underline">
              <span>🧠</span> Domande Frequenti (FAQ)
            </NuxtLink>
          </li>
          <li>
            <NuxtLink :to="getMainUrl('/status')" external class="text-emerald-300 hover:text-emerald-200 text-xs font-semibold flex items-center gap-2 transition-all hover:translate-x-1 no-underline">
              <span>🟢</span> API Status &amp; Latency
            </NuxtLink>
          </li>
          <li>
            <a href="https://github.com/alexdpl/devkernelpulse" target="_blank" rel="noopener noreferrer" class="text-slate-300 hover:text-cyan-300 text-xs font-semibold flex items-center gap-2 transition-all hover:translate-x-1 no-underline">
              <span>🐙</span> GitHub Repository &nearr;
            </a>
          </li>
        </ul>
      </nav>

      <!-- SEZIONE 4: RISORSE & LEGALE -->
      <nav aria-label="Risorse e Informazioni Legali" class="flex flex-col gap-4">
        <h4 class="text-amber-300 text-xs font-mono font-extrabold tracking-widest uppercase m-0">
          📜 RISORSE &amp; LEGALE
        </h4>
        <ul class="flex flex-col gap-2.5 list-none p-0 m-0">
          <li>
            <NuxtLink :to="getMainUrl('/features')" external class="text-amber-300 hover:text-amber-200 text-xs font-semibold flex items-center gap-2 transition-all hover:translate-x-1 no-underline">
              <span>✨</span> Funzionalità Ecosistema
            </NuxtLink>
          </li>
          <li>
            <NuxtLink :to="getMainUrl('/about')" external class="text-slate-300 hover:text-amber-300 text-xs font-semibold flex items-center gap-2 transition-all hover:translate-x-1 no-underline">
              <span>👥</span> Chi Siamo
            </NuxtLink>
          </li>
          <li>
            <NuxtLink :to="getMainUrl('/guidelines')" external class="text-slate-300 hover:text-amber-300 text-xs font-semibold flex items-center gap-2 transition-all hover:translate-x-1 no-underline">
              <span>📄</span> Linee Guida Community
            </NuxtLink>
          </li>
          <li>
            <NuxtLink :to="getMainUrl('/legal/privacy')" external class="text-slate-300 hover:text-amber-300 text-xs font-semibold flex items-center gap-2 transition-all hover:translate-x-1 no-underline">
              <span>🛡️</span> Privacy Policy (GDPR)
            </NuxtLink>
          </li>
          <li>
            <NuxtLink :to="getMainUrl('/legal/terms')" external class="text-slate-300 hover:text-amber-300 text-xs font-semibold flex items-center gap-2 transition-all hover:translate-x-1 no-underline">
              <span>⚖️</span> Termini, Rinnovi &amp; Rimborsi
            </NuxtLink>
          </li>
          <li>
            <NuxtLink :to="getMainUrl('/legal/cookie-policy')" external class="text-slate-300 hover:text-amber-300 text-xs font-semibold flex items-center gap-2 transition-all hover:translate-x-1 no-underline">
              <span>🍪</span> Cookie Policy
            </NuxtLink>
          </li>
          <li>
            <NuxtLink :to="getMainUrl('/roadmap')" external class="text-slate-300 hover:text-amber-300 text-xs font-semibold flex items-center gap-2 transition-all hover:translate-x-1 no-underline">
              <span>🚀</span> Roadmap Ecosistema 2026
            </NuxtLink>
          </li>
          <li>
            <NuxtLink :to="getMainUrl('/contact')" external class="text-slate-300 hover:text-amber-300 text-xs font-semibold flex items-center gap-2 transition-all hover:translate-x-1 no-underline">
              <span>📧</span> Contatti &amp; Supporto
            </NuxtLink>
          </li>
        </ul>
      </nav>
    </div>

    <!-- BOTTOM BAR UNIFICATA -->
    <div class="border-t border-slate-800/80 mt-12 pt-6 pb-24 lg:pb-14 bg-[#010410]">
      <div class="max-w-7xl mx-auto px-6 lg:pl-44 lg:pr-64 flex flex-col xl:flex-row justify-between items-center gap-3 text-center xl:text-left">
        <p class="text-xs text-slate-400 leading-relaxed m-0">
          &copy; {{ currentYear }} <span class="text-emerald-400 font-bold">DevKernelPulse</span> &mdash; Alessandro De Paola &bull; Torino (TO), Italia &bull; C.F. DPLLSN76A03E020X &bull; <a href="mailto:support@devkernelpulse.org" class="text-slate-300 hover:text-emerald-400 underline">support@devkernelpulse.org</a>
        </p>

        <div id="footer-secret-quest" class="flex flex-wrap items-center justify-center xl:justify-end gap-2 text-[11px] font-mono text-slate-400">
          <span class="inline-flex items-center gap-1.5">
            <span class="w-2 h-2 rounded-full bg-emerald-400 shrink-0"></span>
            <span>Kernel v2.8.0 - PURE-SQL Next &bull; Sentinel Network&copy;</span>
          </span>
          <NuxtLink
            :to="getMainUrl('/quests')"
            external
            title="Secret Quest Key: riscattala su /quests per +50 XP e Badge Explorer!"
            class="px-2.5 py-0.5 rounded-md bg-violet-500/10 border border-violet-500/35 text-violet-300 hover:text-emerald-300 hover:border-emerald-400 text-[10px] font-bold no-underline transition-colors"
          >
            🔑 DKP-VAULT-2026-GENESIS
          </NuxtLink>
        </div>
      </div>
    </div>
  </footer>
</template>