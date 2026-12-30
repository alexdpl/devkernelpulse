// nuxt.config.ts
import { fileURLToPath } from 'node:url'

export default defineNuxtConfig({
  compatibilityDate: '2026-09-25',

  future: {
    compatibilityVersion: 4
  },

  devtools: { enabled: true },

  devServer: {
    host: 'localhost',
    port: 3000
  },

  // 🟢 ROUTE RULES: Gestione Caching, Redirect SEO ed Isolamento API Nitro Engine
  routeRules: {
    // Asset statici immutabili con hash di build
    '/_nuxt/**': {
      headers: {
        'Cache-Control': 'public, max-age=31536000, immutable',
        'CDN-Cache-Control': 'max-age=31536000, immutable'
      }
    },

    // Redirect permanenti 301 dalle vecchie route duplicate alle canoniche /docs/*
    '/faq': { redirect: { to: '/docs/faq', statusCode: 301 } },
    '/legal/cookies': { redirect: { to: '/legal/cookie-policy', statusCode: 301 } },
    '/ecosystem': { redirect: { to: '/docs/ecosystem', statusCode: 301 } },
    '/tools/graphrag': { redirect: { to: '/tools/sentinel-graphrag', statusCode: 301 } },
    // Redirect permanenti 301 degli hub HN dismessi
    '/news': { redirect: { to: '/nodes', statusCode: 301 } },
    '/feed': { redirect: { to: '/nodes', statusCode: 301 } },
    '/feed/**': { redirect: { to: '/nodes', statusCode: 301 } },
    '/newest': { redirect: { to: '/nodes', statusCode: 301 } },
    '/newest/**': { redirect: { to: '/nodes', statusCode: 301 } },
    '/ask': { redirect: { to: '/nodes', statusCode: 301 } },
    '/ask/**': { redirect: { to: '/nodes', statusCode: 301 } },
    '/show': { redirect: { to: '/#bounties-home', statusCode: 301 } },
    '/show/**': { redirect: { to: '/#bounties-home', statusCode: 301 } },
    // Pannello Admin & Webmail: Nessuna cache Edge, nessuna interferenza SSR
    '/admin/**': {
      ssr: false,
      cache: false,
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
        'CDN-Cache-Control': 'no-store'
      }
    },
	
    // API Amministrative, Cron, Sentinel & Mail: Nessuna cache
    '/api/admin/**': {
      cache: false,
      cors: true,
      headers: { 'Cache-Control': 'no-store, max-age=0', 'CDN-Cache-Control': 'no-store' }
    },
    '/api/sentinel/**': {
      cache: false,
      cors: true,
      headers: { 'Cache-Control': 'no-store, max-age=0', 'CDN-Cache-Control': 'no-store' }
    },
    '/api/mail/**': {
      cache: false,
      cors: true,
      headers: { 'Cache-Control': 'no-store, max-age=0', 'CDN-Cache-Control': 'no-store' }
    },
    '/api/newsletter/**': {
      cache: false,
      cors: true,
      headers: { 'Cache-Control': 'no-store, max-age=0', 'CDN-Cache-Control': 'no-store' }
    },
    '/api/autoresponder/**': {
      cache: false,
      cors: true,
      headers: { 'Cache-Control': 'no-store, max-age=0', 'CDN-Cache-Control': 'no-store' }
    },

    // Default fail-closed per tutte le API: nessuna cache Edge/CDN salvo opt-in esplicito (es. /api/blog/**)
    '/api/**': {
      cache: false,
      headers: {
        'Cache-Control': 'no-store, max-age=0',
        'CDN-Cache-Control': 'no-store'
      }
    },
    // API Blog: Cache Edge allineata (2 min) per aggiornamenti rapidi post/commenti/karma
    '/api/blog/**': {
      headers: {
        'Cache-Control': 'public, max-age=60, s-maxage=120, stale-while-revalidate=600',
        'CDN-Cache-Control': 'max-age=120, stale-while-revalidate=600'
      }
    },
    // Rotte autenticate, dinamiche e pagamenti: mai in cache Edge/Cloudflare
    '/api-console': {
      cache: false,
      headers: { 'Cache-Control': 'no-store, max-age=0', 'CDN-Cache-Control': 'no-store' }
    },
    '/api-console/**': {
      cache: false,
      headers: { 'Cache-Control': 'no-store, max-age=0', 'CDN-Cache-Control': 'no-store' }
    },
    '/settings': {
      cache: false,
      headers: { 'Cache-Control': 'no-store, max-age=0', 'CDN-Cache-Control': 'no-store' }
    },
    '/settings/**': {
      cache: false,
      headers: { 'Cache-Control': 'no-store, max-age=0', 'CDN-Cache-Control': 'no-store' }
    },
    '/login': {
      cache: false,
      headers: { 'Cache-Control': 'no-store, max-age=0', 'CDN-Cache-Control': 'no-store' }
    },
    '/user/**': {
      cache: false,
      headers: { 'Cache-Control': 'no-store, max-age=0', 'CDN-Cache-Control': 'no-store' }
    },
    '/api/auth/**': {
      cache: false,
      headers: { 'Cache-Control': 'no-store, max-age=0', 'CDN-Cache-Control': 'no-store' }
    },
    '/api/user/**': {
      cache: false,
      headers: { 'Cache-Control': 'no-store, max-age=0', 'CDN-Cache-Control': 'no-store' }
    },
    '/api/nexus/**': {
      cache: false,
      headers: { 'Cache-Control': 'no-store, max-age=0', 'CDN-Cache-Control': 'no-store' }
    },
    '/api/checkout/**': {
      cache: false,
      headers: { 'Cache-Control': 'no-store, max-age=0', 'CDN-Cache-Control': 'no-store' }
    },
    '/api/webhooks/**': {
      cache: false,
      headers: { 'Cache-Control': 'no-store, max-age=0', 'CDN-Cache-Control': 'no-store' }
    },
    '/api/ai/**': {
      cache: false,
      headers: { 'Cache-Control': 'no-store, max-age=0', 'CDN-Cache-Control': 'no-store' }
    },
    '/api/tools/**': {
      cache: false,
      headers: { 'Cache-Control': 'no-store, max-age=0', 'CDN-Cache-Control': 'no-store' }
    },
    '/api/feed/**': {
      cache: false,
      headers: { 'Cache-Control': 'no-store, max-age=0', 'CDN-Cache-Control': 'no-store' }
    },
    '/api/posts/**': {
      cache: false,
      headers: { 'Cache-Control': 'no-store, max-age=0', 'CDN-Cache-Control': 'no-store' }
    },
    '/api/comments/**': {
      cache: false,
      headers: { 'Cache-Control': 'no-store, max-age=0', 'CDN-Cache-Control': 'no-store' }
    },
    // Pagine HTML SSR pubbliche: cache Edge breve (s-maxage=60) solo senza Set-Cookie
    '/sitemap.xml': {
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400',
        'CDN-Cache-Control': 'max-age=3600, stale-while-revalidate=86400'
      }
    },
    '/rss.xml': {
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'public, max-age=300, s-maxage=1800, stale-while-revalidate=3600',
        'CDN-Cache-Control': 'max-age=1800, stale-while-revalidate=3600'
      }
    },
    '/**': {
      headers: {
        'Cache-Control': 'public, max-age=0, s-maxage=60, stale-while-revalidate=300',
        'CDN-Cache-Control': 'max-age=60, stale-while-revalidate=300'
      }
    }
  },

  // 🟢 NITRO ENGINE CONFIGURATION (Server-Side)
  nitro: {
    experimental: {
      asyncContext: true
    }
  },

  // 🟢 RUNTIME CONFIGURATION (Server & Public)
  runtimeConfig: {
    stripeSecretKey: process.env.STRIPE_SECRET_KEY || '',
    stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET || '',
    geminiApiKey: process.env.GEMINI_API_KEY || '',
    databaseUrl: process.env.DATABASE_URL || '',
    cronSecret: process.env.CRON_SECRET || process.env.NUXT_CRON_SECRET || '',
    indexNowKey: process.env.INDEXNOW_KEY || process.env.NUXT_INDEXNOW_KEY || '',
    adminSecret: process.env.ADMIN_SECRET || process.env.NUXT_ADMIN_SECRET || '',

    smtpHost: process.env.SMTP_HOST || process.env.NUXT_SMTP_HOST || 'smtp-relay.brevo.com',
    smtpPort: Number(process.env.SMTP_PORT || process.env.NUXT_SMTP_PORT || 587),
    smtpUser: process.env.SMTP_USER || process.env.NUXT_SMTP_USER || '',
    smtpPass: process.env.SMTP_PASS || process.env.NUXT_SMTP_PASS || '',
    smtpFrom: process.env.SMTP_FROM || process.env.NUXT_SMTP_FROM || 'Alessandro | DevKernelPulse <alex@devkernelpulse.org>',

    public: {
      stripePublicKey: process.env.NUXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || process.env.STRIPE_PUBLIC_KEY || '',
      siteUrl: process.env.NUXT_PUBLIC_SITE_URL || 'https://devkernelpulse.org',
      apiUrl: process.env.NUXT_PUBLIC_API_URL || 'https://api.devkernelpulse.org',
      mailUrl: process.env.NUXT_PUBLIC_MAIL_URL || 'https://mail.devkernelpulse.org'
    }
  },

  // 🟢 HEAD & META TAGS SEO
  app: {
    head: {
      htmlAttrs: { lang: 'it' },
      title: 'DevKernelPulse — The Next-Gen Developer & AI Ecosystem',
      meta: [
        { name: 'author', content: 'Alexdpl - DevKernelPulse Architecture' },
        { name: 'robots', content: 'index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1' },
        { name: 'keywords', content: 'DevKernelPulse, Nuxt 4, OpenUI Studio, OpenRouter, Neon DB, AI Gateway, API Key Management' },
        { name: 'description', content: 'Piattaforma SaaS avanzata per Nuxt 4 con Neural Playground, OpenUI Studio, Proof-of-Code Vault e API Gateway protetto.' },

        { property: 'og:type', content: 'website' },
        { property: 'og:site_name', content: 'DevKernelPulse v2.8.0-PURE-SQL-NEXT' },
        { property: 'og:title', content: 'DevKernelPulse — The Next-Gen Developer & AI Ecosystem' },
        { property: 'og:description', content: 'Piattaforma SaaS avanzata per Nuxt 4 con Neural Playground, OpenUI Studio, Proof-of-Code Vault e API Gateway protetto.' },
        { property: 'og:image', content: 'https://devkernelpulse.org/og-cover.png' },

        { name: 'twitter:card', content: 'summary_large_image' },
        { name: 'twitter:title', content: 'DevKernelPulse v2.8.0-PURE-SQL-NEXT' },
        { name: 'twitter:description', content: 'Costruisci, proteggi e monetizza le tue app con Nuxt 4 e IA decentralizzata.' },
        { name: 'twitter:image', content: 'https://devkernelpulse.org/og-cover.png' }
      ],
      link: [
        { rel: 'icon', type: 'image/svg+xml', href: '/dkp-logo.svg' }
      ]
    }
  },

  // 🟢 VITE BUNDLER OPTIMIZATION
  vite: {
    optimizeDeps: {
      include: [
        'prismjs',
        'sanitize-html'
      ]
    }
  },

  // 🟢 STYLES & TAILWIND
  modules: [
    '@nuxtjs/tailwindcss'
  ],

  tailwindcss: {
    cssPath: '~/assets/css/main.css',
    configPath: 'tailwind.config.js',
    exposeConfig: false,
    viewer: false
  },

  css: [
    '~/assets/css/main.css',
    'prismjs/themes/prism-tomorrow.css'
  ],

  // 🟢 ALIAS & AUTO-IMPORTS DKP KERNEL
  alias: {
    '~~/drizzle': fileURLToPath(new URL('./drizzle', import.meta.url)),
    '@core': fileURLToPath(new URL('./devkernelpulse-core', import.meta.url))
  },

  imports: {
    dirs: [
      '~/composables',
      '~/utils'
    ]
  },

  components: {
    dirs: [
      '~/components'
    ]
  }
})