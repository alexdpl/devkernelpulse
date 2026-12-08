export default defineNuxtPlugin(async () => {
  const route = useRoute()
  const config = useRuntimeConfig()
  const fallbackBase = (config.public?.siteUrl || 'https://devkernelpulse.org').replace(/\/+$/, '')

  const { data: seoData } = await useFetch<{
    ok: boolean
    seo?: {
      siteTitle: string
      metaDescription: string
      ogImage: string
      robotsPolicy: string
      canonicalBase: string
    }
  }>('/api/seo', {
    key: 'dkp-global-seo',
    default: () => ({ ok: true })
  })

  const globalSeo = computed(() => seoData.value?.seo)
  const canonicalBase = computed(() =>
    (globalSeo.value?.canonicalBase || fallbackBase).replace(/\/+$/, '')
  )

  const canonicalUrl = computed(() => {
    const cleanPath = route.path === '/' ? '/' : route.path.replace(/\/+$/, '')
    return `${canonicalBase.value}${cleanPath}`
  })

  const isNoIndexRoute = computed(() =>
    route.path.startsWith('/admin') ||
    route.path.startsWith('/user') ||
    route.path.startsWith('/login') ||
    route.path.startsWith('/submit')
  )

  useHead({
    link: [
      {
        rel: 'canonical',
        href: canonicalUrl
      }
    ]
  })

  useSeoMeta({
    title: () => globalSeo.value?.siteTitle || 'DevKernelPulse — The Next-Gen Developer & AI Ecosystem',
    description: () =>
      globalSeo.value?.metaDescription ||
      'Piattaforma SaaS avanzata per Nuxt 4 con Neural Playground, OpenUI Studio, Proof-of-Code Vault e API Gateway protetto.',
    ogUrl: canonicalUrl,
    ogImage: () => globalSeo.value?.ogImage || `${canonicalBase.value}/og-cover.png`,
    twitterImage: () => globalSeo.value?.ogImage || `${canonicalBase.value}/og-cover.png`,
    robots: () => (isNoIndexRoute.value ? 'noindex, nofollow' : globalSeo.value?.robotsPolicy || 'index, follow')
  })
})