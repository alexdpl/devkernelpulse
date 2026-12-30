<!-- app/components/admin/DkpAdminShell.vue -->
<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { canAccessAdminPath, getRoleMeta } from '~/utils/rbac'

interface Props {
  title: string
  subtitle?: string
  badge?: string
  seoTitle?: string
  seoDescription?: string
}

const props = withDefaults(defineProps<Props>(), {
  subtitle: 'Cruscotto operativo v2.8.0 Pure SQL Next • Sentinel Network & SHA-256 Vault',
  badge: 'DEVKERNELPULSE PRO V2.8.0 • PURE SQL NEXT & SHA-256 VAULT',
  seoTitle: 'Admin Control Panel — DevKernelPulse',
  seoDescription: 'Pannello amministrativo DevKernelPulse v2.8.0 Pure SQL Next.'
})

useDkpSeo({
  title: props.seoTitle,
  description: props.seoDescription,
  noindex: true
})

const route = useRoute()
const { currentUser } = useAuthCore()

const roleMeta = computed(() => getRoleMeta(currentUser.value?.role, currentUser.value?.username))

const allAdminNavItems = [
  { to: '/admin', label: 'Overview SuperAdmin' },
  { to: '/admin/redazione', label: 'Area Redazione' },
  { to: '/admin/moderazione', label: 'Area Moderazione' },
  { to: '/admin/curator', label: 'Area Curator' },
  { to: '/admin/auditor', label: 'Area Auditor' },
  { to: '/admin/sentinels', label: 'Ruflo & Sentinels' },
  { to: '/admin/nodes', label: 'Nodi & Forum' },
  { to: '/admin/blog', label: 'Editorial Blog' },
  { to: '/admin/api-gateway', label: 'API Gateway' },
  { to: '/admin/mail', label: 'Mail Center' },
  { to: '/admin/newsletter', label: 'Newsletter' },
  { to: '/admin/autoresponder', label: 'Autoresponder' },
  { to: '/admin/shop', label: 'Shop & ADS' },
  { to: '/admin/jobs', label: 'Tech Jobs' },
  { to: '/admin/bounties', label: 'Bounties' },
  { to: '/admin/users', label: 'Utenti & RBAC' },
  { to: '/admin/metrics', label: 'Metriche & Funnel' },
  { to: '/admin/telemetry', label: 'Live Telemetry' },
  { to: '/admin/diagnostic', label: 'Diagnostic' },
  { to: '/admin/seo', label: 'SEO & Sitemap' },
  { to: '/admin/translator', label: 'Translator Hub' }
]

const visibleNavItems = computed(() => {
  const role = currentUser.value?.role
  const uname = currentUser.value?.username
  if (!role && !uname) return allAdminNavItems
  const filtered = allAdminNavItems.filter((item) => canAccessAdminPath(item.to, role, uname))
  return filtered.length > 0 ? filtered : allAdminNavItems
})

function isNavActive(target: string) {
  if (target === '/admin') return route.path === '/admin'
  if (target === '/admin/mail') return route.path === '/admin/mail'
  if (target === '/admin/autoresponder') {
    return route.path === '/admin/autoresponder' || route.path === '/admin/mail/autoresponder'
  }
  return route.path === target || route.path.startsWith(`${target}/`)
}
</script>

<template>
  <div class="dkp-admin-root bg-dkp-bg text-dkp-text font-display min-h-screen bg-grid-pattern relative selection:bg-dkp-accent selection:text-slate-950">
    <div class="fixed inset-0 pointer-events-none overflow-hidden z-0">
      <div class="absolute top-1/4 left-1/4 w-96 h-96 bg-cyan-500/10 rounded-full blur-3xl"></div>
      <div class="absolute bottom-1/4 right-1/4 w-96 h-96 bg-violet-500/10 rounded-full blur-3xl"></div>
    </div>

    <!-- TOP TELEMETRY BAR -->
    <div class="relative z-20 border-b border-dkp-border/80 bg-[#050914]/90 backdrop-blur-md">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
        <div class="flex flex-wrap items-center gap-3">
          <span class="inline-flex items-center gap-1.5 text-emerald-400 font-extrabold">
            <span class="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shadow-[0_0_8px_#34d399]"></span>
            KERNEL CONTROL PLANE
          </span>
          <span class="text-slate-600 hidden sm:inline">|</span>
          <span class="text-slate-300 hidden sm:inline">ENGINE: <strong class="text-cyan-300">v2.8.0-PURE-SQL-NEXT</strong></span>
          <span class="text-slate-600 hidden md:inline">|</span>
          <span class="text-amber-300 font-bold">
            {{ roleMeta.icon }} {{ roleMeta.badgeText }}
          </span>
        </div>

        <div class="flex items-center gap-2">
          <NuxtLink
            to="/nodes/n/blockchain-vault"
            class="px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/35 text-emerald-300 hover:text-white font-bold no-underline transition-colors"
          >
            n/blockchain-vault
          </NuxtLink>
          <NuxtLink
            to="/"
            class="px-2.5 py-1 rounded-lg bg-cyan-500/10 border border-cyan-500/35 text-cyan-300 hover:text-white font-bold no-underline transition-colors"
          >
            &larr; Torna alla Home
          </NuxtLink>
        </div>
      </div>
    </div>

    <div class="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-6 md:py-8 space-y-6">
      <!-- NAVBAR MODULI PER RUOLO -->
      <nav aria-label="Admin Navigation" class="bg-dkp-card/95 border border-dkp-border rounded-2xl p-3 font-mono text-xs card-glow">
        <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
          <NuxtLink
            v-for="item in visibleNavItems"
            :key="item.to"
            :to="item.to"
            :class="[
              'flex items-center justify-center text-center px-2.5 py-2 rounded-xl font-bold no-underline transition-all border truncate',
              isNavActive(item.to)
                ? 'bg-gradient-to-r from-emerald-400 to-cyan-400 text-slate-950 border-cyan-300 font-extrabold shadow-[0_0_15px_rgba(34,211,238,0.25)]'
                : 'bg-[#050914] text-slate-200 hover:text-dkp-accent border-dkp-border hover:border-cyan-400/50'
            ]"
          >
            {{ item.label }}
          </NuxtLink>
        </div>
      </nav>

      <!-- HEADER PAGINA -->
      <header class="bg-dkp-card/95 border border-dkp-border rounded-2xl p-6 card-glow flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div class="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 font-mono text-[11px] font-bold mb-2">
            {{ badge }}
          </div>
          <h1 class="text-2xl sm:text-3xl font-extrabold text-white tracking-tight m-0">
            {{ title }}
          </h1>
          <p class="text-slate-400 text-sm mt-1 mb-0">
            {{ subtitle }}
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2.5">
          <slot name="actions" />
        </div>
      </header>

      <slot />
    </div>
  </div>
</template>
