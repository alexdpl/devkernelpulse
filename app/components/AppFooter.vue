<!-- app/components/AppFooter.vue -->
<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useDkpTranslator } from '~/composables/useDkpTranslator'

const currentYear = ref('2027')

onMounted(() => {
  currentYear.value = new Date().getFullYear().toString()
})

const { getMainUrl } = useDomain()
const { t } = useDkpTranslator()
const footerNewsletterEmail = ref('')
const footerNewsletterLoading = ref(false)
const footerNewsletterMsg = ref('')
const footerNewsletterError = ref(false)

interface SocialLink {
  id: 'ai-lounge' | 'github' | 'x' | 'linkedin' | 'reddit' | 'instagram' | 'facebook'
  label: string
  href: string
  ariaLabel: string
  hoverClass: string
}

const socialLinks: SocialLink[] = [
  {
    id: 'ai-lounge',
    label: 'AI Lounge',
    ariaLabel: 'Seguici su AI Lounge (@alexdpl)',
    href: 'https://ai.lounge.ai/@alexdpl',
    hoverClass: 'hover:border-[#ec6347]/70 hover:text-[#ec6347] hover:bg-[#ec6347]/10'
  },
  {
    id: 'github',
    label: 'GitHub',
    ariaLabel: 'Profilo GitHub di Alessandro De Paola',
    href: 'https://github.com/alexdpl/',
    hoverClass: 'hover:border-slate-300/70 hover:text-white hover:bg-slate-800/80'
  },
  {
    id: 'x',
    label: 'X',
    ariaLabel: 'Profilo X (@alexdpl76)',
    href: 'https://x.com/alexdpl76',
    hoverClass: 'hover:border-cyan-400/70 hover:text-white hover:bg-cyan-500/10'
  },
  {
    id: 'linkedin',
    label: 'LinkedIn',
    ariaLabel: 'Profilo LinkedIn',
    href: 'https://www.linkedin.com/in/alexdpl/',
    hoverClass: 'hover:border-sky-400/70 hover:text-sky-300 hover:bg-sky-500/10'
  },
  {
    id: 'reddit',
    label: 'Reddit',
    ariaLabel: 'Profilo Reddit',
    href: 'https://reddit.com/user/alexdpl',
    hoverClass: 'hover:border-orange-400/70 hover:text-orange-300 hover:bg-orange-500/10'
  },
  {
    id: 'instagram',
    label: 'Instagram',
    ariaLabel: 'Profilo Instagram',
    href: 'https://www.instagram.com/il.turkino/',
    hoverClass: 'hover:border-pink-400/70 hover:text-pink-300 hover:bg-pink-500/10'
  },
  {
    id: 'facebook',
    label: 'Facebook',
    ariaLabel: 'Profilo Facebook',
    href: 'https://www.facebook.com/alessandro.depaola/',
    hoverClass: 'hover:border-blue-400/70 hover:text-blue-300 hover:bg-blue-500/10'
  }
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
    footerNewsletterMsg.value = res?.message || t('footerNewsletterOk')
  } catch (err: any) {
    footerNewsletterError.value = true
    footerNewsletterMsg.value = err?.data?.statusMessage || t('footerNewsletterErr')
  } finally {
    footerNewsletterLoading.value = false
  }
}
</script>

<template>
  <footer class="bg-[#020617] border-t border-emerald-500/40 text-slate-400 font-sans mt-24 pt-12">
    <!-- NEWSLETTER BAR ECOSISTEMA DKP -->
    <div class="max-w-7xl mx-auto px-6 mb-10">
      <div class="bg-gradient-to-r from-[#060d1f] via-[#0a142d] to-[#060d1f] border border-emerald-500/40 rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 shadow-[0_0_30px_rgba(16,185,129,0.1)]">
        <div class="space-y-1 max-w-xl">
          <div class="inline-flex items-center gap-2 text-[10px] font-mono font-extrabold uppercase tracking-widest text-emerald-400">
            <span>📬</span>
            <span>DKP WEEKLY KERNEL DIGEST • v2.8</span>
          </div>
          <h3 class="text-base sm:text-lg font-extrabold text-white m-0">
            {{ t('footerNewsletterTitle') }}
          </h3>
          <p class="text-xs text-slate-400 m-0">
            {{ t('footerNewsletterSub') }}
          </p>
        </div>

        <form @submit.prevent="submitFooterNewsletter" class="w-full lg:w-auto flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <input
            v-model="footerNewsletterEmail"
            type="email"
            required
            placeholder="dev@dominio.org"
            :aria-label="t('footerNewsletterAria')"
            class="w-full sm:w-64 bg-[#020617] border border-slate-700 focus:border-emerald-400 text-white px-3.5 py-2.5 rounded-xl font-mono text-xs outline-none box-border"
          />
          <button
            type="submit"
            :disabled="footerNewsletterLoading || !footerNewsletterEmail.trim()"
            class="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-mono font-extrabold text-xs border-none cursor-pointer transition-colors whitespace-nowrap"
          >
            {{ footerNewsletterLoading ? t('footerNewsletterLoading') : t('footerNewsletterBtn') }}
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

    <!-- GRIGLIA 4 COLONNE BILANCIATE -->
    <div class="max-w-7xl mx-auto px-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 lg:gap-10">
      <!-- SEZIONE 1: BRAND & ECOSISTEMA -->
      <section aria-label="Brand ed Ecosistema" class="flex flex-col gap-3.5">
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
          {{ t('footerTagline') }}
        </p>

        <nav aria-label="Navigazione Ecosistema" class="mt-0.5">
          <ul class="flex flex-col gap-2 list-none p-0 m-0">
            <li>
              <NuxtLink :to="getMainUrl('/docs/ecosystem')" external class="text-slate-300 hover:text-emerald-400 text-xs font-semibold flex items-center gap-2 transition-all hover:translate-x-1 no-underline">
                <span>📘</span> {{ t('footerLinkEcosystem') }}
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
                <span>💳</span> {{ t('footerLinkShop') }}
              </NuxtLink>
            </li>
          </ul>
        </nav>
      </section>

      <!-- SEZIONE 2: DKP TOOLS SUITE -->
      <nav aria-label="DKP Tools Suite" class="flex flex-col gap-3.5">
        <h4 class="text-violet-300 text-xs font-mono font-extrabold tracking-widest uppercase m-0">
          🛠️ DKP TOOLS SUITE
        </h4>
        <ul class="flex flex-col gap-2 list-none p-0 m-0">
          <li>
            <NuxtLink :to="getMainUrl('/tools')" external class="text-slate-300 hover:text-violet-300 text-xs font-semibold flex items-center gap-2 transition-all hover:translate-x-1 no-underline">
              <span>🧰</span> {{ t('footerLinkToolsOverview') }}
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
              <span>🤖</span> {{ t('footerLinkRepoScanner') }}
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
      <nav aria-label="Developers e API" class="flex flex-col gap-3.5">
        <h4 class="text-cyan-300 text-xs font-mono font-extrabold tracking-widest uppercase m-0">
          🔌 DEVELOPERS &amp; API
        </h4>
        <ul class="flex flex-col gap-2 list-none p-0 m-0">
          <li>
            <NuxtLink :to="getMainUrl('/user/dashboard?tab=api')" external class="text-cyan-300 hover:text-cyan-200 text-xs font-semibold flex items-center gap-2 transition-all hover:translate-x-1 no-underline">
              <span>🔑</span> DKP API Console
            </NuxtLink>
          </li>
          <li>
            <NuxtLink :to="getMainUrl('/docs/gamification')" external class="text-emerald-300 hover:text-emerald-200 text-xs font-semibold flex items-center gap-2 transition-all hover:translate-x-1 no-underline">
              <span>🏆</span> {{ t('footerLinkGamification') }}
            </NuxtLink>
          </li>
          <li>
            <NuxtLink :to="getMainUrl('/quests')" external class="text-violet-300 hover:text-violet-200 text-xs font-semibold flex items-center gap-2 transition-all hover:translate-x-1 no-underline">
              <span>🎯</span> {{ t('footerLinkQuests') }}
            </NuxtLink>
          </li>
          <li>
            <NuxtLink :to="getMainUrl('/docs/api')" external class="text-slate-300 hover:text-cyan-300 text-xs font-semibold flex items-center gap-2 transition-all hover:translate-x-1 no-underline">
              <span>📖</span> {{ t('footerLinkApiDocs') }}
            </NuxtLink>
          </li>
          <li>
            <NuxtLink :to="getMainUrl('/docs/sdk')" external class="text-slate-300 hover:text-cyan-300 text-xs font-semibold flex items-center gap-2 transition-all hover:translate-x-1 no-underline">
              <span>⚙️</span> {{ t('footerLinkSdkDocs') }}
            </NuxtLink>
          </li>
          <li>
            <NuxtLink :to="getMainUrl('/docs/cli-automation')" external class="text-slate-300 hover:text-cyan-300 text-xs font-semibold flex items-center gap-2 transition-all hover:translate-x-1 no-underline">
              <span>🧬</span> DKP CLI, dkp-mcp &amp; Automation
            </NuxtLink>
          </li>
          <li>
            <NuxtLink :to="getMainUrl('/docs/faq')" external class="text-slate-300 hover:text-cyan-300 text-xs font-semibold flex items-center gap-2 transition-all hover:translate-x-1 no-underline">
              <span>🧠</span> {{ t('footerLinkFaq') }}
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
      <nav :aria-label="t('footerResourcesAria')" class="flex flex-col gap-3.5">
        <h4 class="text-amber-300 text-xs font-mono font-extrabold tracking-widest uppercase m-0">
          📜 {{ t('footerResourcesTitle') }}
        </h4>
        <ul class="flex flex-col gap-2 list-none p-0 m-0">
          <li>
            <NuxtLink :to="getMainUrl('/features')" external class="text-amber-300 hover:text-amber-200 text-xs font-semibold flex items-center gap-2 transition-all hover:translate-x-1 no-underline">
              <span>✨</span> {{ t('footerLinkFeatures') }}
            </NuxtLink>
          </li>
          <li>
            <NuxtLink :to="getMainUrl('/about')" external class="text-slate-300 hover:text-amber-300 text-xs font-semibold flex items-center gap-2 transition-all hover:translate-x-1 no-underline">
              <span>👥</span> {{ t('footerLinkAbout') }}
            </NuxtLink>
          </li>
          <li>
            <NuxtLink :to="getMainUrl('/guidelines')" external class="text-slate-300 hover:text-amber-300 text-xs font-semibold flex items-center gap-2 transition-all hover:translate-x-1 no-underline">
              <span>📄</span> {{ t('footerLinkGuidelines') }}
            </NuxtLink>
          </li>
          <li>
            <NuxtLink :to="getMainUrl('/legal/privacy')" external class="text-slate-300 hover:text-amber-300 text-xs font-semibold flex items-center gap-2 transition-all hover:translate-x-1 no-underline">
              <span>🛡️</span> Privacy Policy (GDPR)
            </NuxtLink>
          </li>
          <li>
            <NuxtLink :to="getMainUrl('/legal/terms')" external class="text-slate-300 hover:text-amber-300 text-xs font-semibold flex items-center gap-2 transition-all hover:translate-x-1 no-underline">
              <span>⚖️</span> {{ t('footerLinkTerms') }}
            </NuxtLink>
          </li>
          <li>
            <NuxtLink :to="getMainUrl('/legal/cookie-policy')" external class="text-slate-300 hover:text-amber-300 text-xs font-semibold flex items-center gap-2 transition-all hover:translate-x-1 no-underline">
              <span>🍪</span> Cookie Policy
            </NuxtLink>
          </li>
          <li>
            <NuxtLink :to="getMainUrl('/roadmap')" external class="text-slate-300 hover:text-amber-300 text-xs font-semibold flex items-center gap-2 transition-all hover:translate-x-1 no-underline">
              <span>🚀</span> {{ t('footerLinkRoadmap') }}
            </NuxtLink>
          </li>
          <li>
            <NuxtLink :to="getMainUrl('/contact')" external class="text-slate-300 hover:text-amber-300 text-xs font-semibold flex items-center gap-2 transition-all hover:translate-x-1 no-underline">
              <span>📧</span> {{ t('footerLinkContact') }}
            </NuxtLink>
          </li>
        </ul>
      </nav>
    </div>

    <!-- BARRA SOCIAL ORIZZONTALE COMPATTA -->
    <div class="max-w-7xl mx-auto px-6 mt-8">
      <div class="border-t border-slate-800/80 pt-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
        <span class="text-[11px] font-mono font-extrabold uppercase tracking-widest text-slate-400">
          Seguici &amp; Community
        </span>

        <nav aria-label="Profili social ufficiali" class="flex flex-wrap items-center gap-2">
          <a
            v-for="soc in socialLinks"
            :key="soc.id"
            :href="soc.href"
            target="_blank"
            rel="noopener noreferrer"
            :aria-label="soc.ariaLabel"
            :class="[
              'inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#090d16]/90 border border-slate-800 text-slate-300 font-mono text-[11px] font-bold no-underline transition-all duration-200 hover:-translate-y-0.5',
              soc.hoverClass
            ]"
          >
            <svg
              viewBox="0 0 24 24"
              aria-hidden="true"
              class="w-3.5 h-3.5 shrink-0"
              fill="none"
            >
              <template v-if="soc.id === 'ai-lounge'">
                <path d="M9.6 7.8L7.6 3.9M14.4 7.8L16.4 3.9" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
                <circle cx="7.3" cy="3.5" r="1.55" fill="currentColor" />
                <circle cx="16.7" cy="3.5" r="1.55" fill="currentColor" />
                <rect x="4.6" y="7.8" width="14.8" height="12.0" rx="4.4" stroke="currentColor" stroke-width="2.1" fill="none" />
                <rect x="1.8" y="11.3" width="2.4" height="5.2" rx="1.2" fill="currentColor" />
                <rect x="19.8" y="11.3" width="2.4" height="5.2" rx="1.2" fill="currentColor" />
                <circle cx="9.3" cy="13.2" r="1.65" fill="currentColor" />
                <circle cx="14.7" cy="13.2" r="1.65" fill="currentColor" />
                <path d="M9.8 16.4c1.1 1.05 3.3 1.05 4.4 0" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" fill="none" />
              </template>
              <template v-else-if="soc.id === 'github'">
                <path fill-rule="evenodd" clip-rule="evenodd" fill="currentColor" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
              </template>
              <template v-else-if="soc.id === 'x'">
                <path fill="currentColor" d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
              </template>
              <template v-else-if="soc.id === 'linkedin'">
                <path fill="currentColor" d="M6.94 8.5H3.56V19h3.38V8.5zM5.25 3.5a1.97 1.97 0 100 3.94 1.97 1.97 0 000-3.94zM20.44 13.02c0-3.15-1.68-4.62-3.93-4.62-1.81 0-2.62 1-3.07 1.7V8.5h-3.38c.04.95 0 10.5 0 10.5h3.38v-5.86c0-.31.02-.63.12-.85.25-.63.82-1.28 1.78-1.28 1.26 0 1.76.96 1.76 2.37V19h3.34v-5.98z" />
              </template>
              <template v-else-if="soc.id === 'reddit'">
                <path fill="currentColor" d="M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10zm5.35-10.97c.72 0 1.3.58 1.3 1.3 0 .5-.29.94-.72 1.15.03.17.05.35.05.53 0 2.67-3.1 4.84-6.98 4.84s-6.98-2.17-6.98-4.84c0-.18.02-.36.05-.53a1.298 1.298 0 01.58-2.45c.35 0 .67.14.9.37 1.02-.73 2.42-1.2 3.97-1.26l.76-3.56a.33.33 0 01.39-.26l2.48.53a.92.92 0 11-.14.66l-2.21-.47-.68 3.17c1.52.07 2.89.54 3.9 1.25.23-.22.55-.36.9-.36zm-7.55 3.12a.95.95 0 100 1.9.95.95 0 000-1.9zm4.4 0a.95.95 0 100 1.9.95.95 0 000-1.9zm-4.02 3.09a.34.34 0 00-.48.48c.58.58 1.48.88 2.3.88.82 0 1.72-.3 2.3-.88a.34.34 0 00-.48-.48c-.44.44-1.17.68-1.82.68-.65 0-1.38-.24-1.82-.68z" />
              </template>
              <template v-else-if="soc.id === 'instagram'">
                <rect x="3" y="3" width="18" height="18" rx="5" stroke="currentColor" stroke-width="2" />
                <circle cx="12" cy="12" r="4" stroke="currentColor" stroke-width="2" />
                <circle cx="17.5" cy="6.5" r="1.2" fill="currentColor" />
              </template>
              <template v-else-if="soc.id === 'facebook'">
                <path fill="currentColor" d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5z" />
              </template>
            </svg>
            <span>{{ soc.label }}</span>
          </a>
        </nav>
      </div>
    </div>

    <!-- BOTTOM BAR UNIFICATA -->
    <div class="border-t border-slate-800/80 mt-6 pt-6 pb-24 lg:pb-14 bg-[#010410]">
      <div class="max-w-7xl mx-auto px-6 lg:pl-44 lg:pr-64 flex flex-col xl:flex-row justify-between items-center gap-3 text-center xl:text-left">
        <p class="text-xs text-slate-400 leading-relaxed m-0">
          &copy; {{ currentYear }} <span class="text-emerald-400 font-bold">DevKernelPulse</span> &mdash; Alessandro De Paola &bull; Torino (TO), Italia &bull; C.F. DPLLSN76A03E020X &bull; <a href="mailto:support@devkernelpulse.org" class="text-slate-300 hover:text-emerald-400 underline">support@devkernelpulse.org</a>
        </p>

        <div id="footer-secret-quest" class="flex flex-wrap items-center justify-center xl:justify-end gap-2 text-[11px] font-mono text-slate-400">
          <span class="inline-flex items-center gap-1.5">
            <span class="w-2 h-2 rounded-full bg-emerald-400 shrink-0"></span>
            <span>Kernel v2.8.0-PURE-SQL-NEXT &bull; v2.8.2 (MIT) &bull; Sentinel Network&copy;</span>
          </span>
          <NuxtLink
            :to="getMainUrl('/quests')"
            external
            :title="t('footerSecretQuestTitle')"
            class="px-2.5 py-0.5 rounded-md bg-violet-500/10 border border-violet-500/35 text-violet-300 hover:text-emerald-300 hover:border-emerald-400 text-[10px] font-bold no-underline transition-colors"
          >
            🔑 DKP-VAULT-2026-GENESIS
          </NuxtLink>
        </div>
      </div>
    </div>
  </footer>
</template>