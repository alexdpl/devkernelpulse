// app/composables/useDkpSeo.ts
import { unref } from 'vue'
import type { Ref, ComputedRef } from 'vue'

type MaybeRef<T> = T | Ref<T> | ComputedRef<T>

export interface DkpBreadcrumbItem {
  name: string
  path?: string
}

export interface DkpSeoOptions {
  title: MaybeRef<string>
  description?: MaybeRef<string>
  image?: MaybeRef<string>
  keywords?: MaybeRef<string>
  type?: 'website' | 'article' | 'forum' | 'collection'
  noindex?: MaybeRef<boolean>
  publishedTime?: MaybeRef<string>
  modifiedTime?: MaybeRef<string>
  authorName?: MaybeRef<string>
  authorUrl?: MaybeRef<string>
  section?: MaybeRef<string>
  commentCount?: MaybeRef<number>
  notarizationHash?: MaybeRef<string>
  canonicalPath?: MaybeRef<string>
  breadcrumbs?: MaybeRef<DkpBreadcrumbItem[]>
}

// Prefissi intermedi che NON hanno una pagina index dedicata (evita 404 nei BreadcrumbList JSON-LD)
const NON_ROUTABLE_PREFIXES = new Set([
  '/nodes/n',
  '/nodes/thread',
  '/nodes/post',
  '/item',
  '/user',
  '/legal'
])

export function useDkpSeo(options: DkpSeoOptions) {
  const route = useRoute()
  const activeLang = useState<string>('dkp_active_lang', () => 'IT')

  const siteName = 'DevKernelPulse'
  const baseUrl = 'https://devkernelpulse.org'
  const defaultOgImage = `${baseUrl}/og-cover.png`

  useHead(() => {
    const title = unref(options.title)

    const rawDesc = unref(options.description)?.trim()
    const description =
      rawDesc && rawDesc.length > 0
        ? rawDesc
        : 'DevKernelPulse — Piattaforma developer con feed tech AI-curati, nodi forum tecnici, API Gateway crittografato e notarizzazione Proof of Code Vault.'

    const rawImage = unref(options.image)?.trim()
    const resolvedImage = !rawImage || rawImage.endsWith('.svg')
      ? defaultOgImage
      : rawImage.startsWith('http')
        ? rawImage
        : `${baseUrl}${rawImage.startsWith('/') ? '' : '/'}${rawImage}`

    const keywords =
      unref(options.keywords) ||
      'DevKernelPulse, DKP, Nuxt 4, Neon PostgreSQL, Pure SQL, Forum Sviluppatori, AI Security Scanner, Proof of Code, SHA-256'

    const explicitPath = unref(options.canonicalPath)
    const rawPath = explicitPath || route.path
    const cleanPath = rawPath === '/' ? '/' : rawPath.replace(/\/+$/, '')
    const canonicalUrl = `${baseUrl}${cleanPath}`

    const isNoindex = Boolean(unref(options.noindex))
    const seoType = options.type || 'website'
    const ogType = seoType === 'article' || seoType === 'forum' ? 'article' : 'website'

    const publishedTime = unref(options.publishedTime)
    const modifiedTime = unref(options.modifiedTime)
    const authorName = unref(options.authorName) || 'Alessandro De Paola'
    const authorUrl = unref(options.authorUrl) || `${baseUrl}/user/alexdpl`
    const section = unref(options.section)
    const commentCount = unref(options.commentCount)
    const notarizationHash = unref(options.notarizationHash)

    const meta: Record<string, string>[] = [
      { key: 'description', name: 'description', content: description },
      { key: 'keywords', name: 'keywords', content: keywords },
      { key: 'author', name: 'author', content: authorName },
      { key: 'theme-color', name: 'theme-color', content: '#020420' },
      {
        key: 'robots',
        name: 'robots',
        content: isNoindex
          ? 'noindex,nofollow'
          : 'index,follow,max-snippet:-1,max-image-preview:large,max-video-preview:-1'
      },

      // Open Graph
      { key: 'og:site_name', property: 'og:site_name', content: siteName },
      { key: 'og:title', property: 'og:title', content: title },
      { key: 'og:description', property: 'og:description', content: description },
      { key: 'og:image', property: 'og:image', content: resolvedImage },
      { key: 'og:image:width', property: 'og:image:width', content: '1200' },
      { key: 'og:image:height', property: 'og:image:height', content: '630' },
      { key: 'og:image:alt', property: 'og:image:alt', content: title },
      { key: 'og:url', property: 'og:url', content: canonicalUrl },
      { key: 'og:type', property: 'og:type', content: ogType },
      { key: 'og:locale', property: 'og:locale', content: 'it_IT' },

      // Twitter / X Card
      { key: 'twitter:card', name: 'twitter:card', content: 'summary_large_image' },
      { key: 'twitter:title', name: 'twitter:title', content: title },
      { key: 'twitter:description', name: 'twitter:description', content: description },
      { key: 'twitter:image', name: 'twitter:image', content: resolvedImage }
    ]

    if (ogType === 'article' && publishedTime) {
      meta.push({ key: 'article:published_time', property: 'article:published_time', content: publishedTime })
    }
    if (ogType === 'article' && modifiedTime) {
      meta.push({ key: 'article:modified_time', property: 'article:modified_time', content: modifiedTime })
    }
    if (ogType === 'article' && section) {
      meta.push({ key: 'article:section', property: 'article:section', content: section })
    }
    if (notarizationHash) {
      meta.push({ key: 'dkp:notarization-sha256', name: 'dkp:notarization-sha256', content: notarizationHash })
    }

    // Costruzione BreadcrumbList pulito (solo route realmente esistenti)
    const customBreadcrumbs = unref(options.breadcrumbs)
    let breadcrumbItems: Record<string, any>[]

    if (customBreadcrumbs && customBreadcrumbs.length > 0) {
      breadcrumbItems = [
        { '@type': 'ListItem', position: 1, name: 'Home', item: baseUrl },
        ...customBreadcrumbs.map((b, i) => ({
          '@type': 'ListItem',
          position: i + 2,
          name: b.name,
          ...(b.path ? { item: b.path.startsWith('http') ? b.path : `${baseUrl}${b.path}` } : {})
        }))
      ]
    } else {
      const segments = cleanPath.split('/').filter(Boolean)
      const validTrail: { name: string; item: string }[] = []

      segments.forEach((seg, idx) => {
        const partialPath = `/${segments.slice(0, idx + 1).join('/')}`
        const isLast = idx === segments.length - 1
        if (isLast || !NON_ROUTABLE_PREFIXES.has(partialPath)) {
          validTrail.push({
            name: decodeURIComponent(seg).replace(/[-_]+/g, ' '),
            item: `${baseUrl}${partialPath}`
          })
        }
      })

      breadcrumbItems = [
        { '@type': 'ListItem', position: 1, name: 'Home', item: baseUrl },
        ...validTrail.map((entry, idx) => ({
          '@type': 'ListItem',
          position: idx + 2,
          name: entry.name,
          item: entry.item
        }))
      ]
    }

    const publisherNode = {
      '@type': 'Organization',
      name: siteName,
      url: baseUrl,
      logo: {
        '@type': 'ImageObject',
        url: defaultOgImage
      }
    }

    const authorNode = {
      '@type': 'Person',
      name: authorName,
      url: authorUrl
    }

    const notarizationProps = notarizationHash
      ? {
          identifier: {
            '@type': 'PropertyValue',
            propertyID: 'DKP-SHA256-VAULT',
            value: notarizationHash
          },
          creativeWorkStatus: 'Verified Hash-Chained Audit Ledger'
        }
      : {}

    let mainEntityJsonLd: Record<string, any>

    if (seoType === 'article') {
      mainEntityJsonLd = {
        '@context': 'https://schema.org',
        '@type': 'TechArticle',
        mainEntityOfPage: { '@type': 'WebPage', '@id': canonicalUrl },
        headline: title,
        description,
        image: resolvedImage,
        url: canonicalUrl,
        inLanguage: 'it-IT',
        ...(section ? { articleSection: section } : {}),
        ...(publishedTime ? { datePublished: publishedTime } : {}),
        ...(modifiedTime ? { dateModified: modifiedTime } : {}),
        ...(typeof commentCount === 'number' ? { commentCount } : {}),
        ...notarizationProps,
        author: authorNode,
        publisher: publisherNode
      }
    } else if (seoType === 'forum') {
      mainEntityJsonLd = {
        '@context': 'https://schema.org',
        '@type': 'DiscussionForumPosting',
        mainEntityOfPage: { '@type': 'WebPage', '@id': canonicalUrl },
        headline: title,
        text: description,
        url: canonicalUrl,
        inLanguage: 'it-IT',
        ...(section ? { about: section } : {}),
        ...(publishedTime ? { datePublished: publishedTime } : {}),
        ...(modifiedTime ? { dateModified: modifiedTime } : {}),
        ...(typeof commentCount === 'number'
          ? {
              interactionStatistic: {
                '@type': 'InteractionCounter',
                interactionType: 'https://schema.org/CommentAction',
                userInteractionCount: commentCount
              }
            }
          : {}),
        ...notarizationProps,
        author: authorNode,
        publisher: publisherNode
      }
    } else if (seoType === 'collection') {
      mainEntityJsonLd = {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: title,
        description,
        url: canonicalUrl,
        inLanguage: 'it-IT',
        isPartOf: { '@type': 'WebSite', name: siteName, url: baseUrl }
      }
    } else {
      mainEntityJsonLd = {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: siteName,
        description,
        url: baseUrl,
        inLanguage: 'it-IT',
        potentialAction: {
          '@type': 'SearchAction',
          target: `${baseUrl}/news?q={search_term_string}`,
          'query-input': 'required name=search_term_string'
        }
      }
    }

    const breadcrumbJsonLd = {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: breadcrumbItems
    }

    return {
      title,
      htmlAttrs: { lang: String(activeLang.value || 'it').toLowerCase() },
      meta,
      link: [
        { key: 'canonical', rel: 'canonical', href: canonicalUrl },
        {
          key: 'rss-feed',
          rel: 'alternate',
          type: 'application/rss+xml',
          title: 'DevKernelPulse RSS Feed',
          href: `${baseUrl}/rss.xml`
        }
      ],
      script: [
        {
          key: 'dkp-ld-main',
          type: 'application/ld+json',
          innerHTML: JSON.stringify(mainEntityJsonLd)
        },
        {
          key: 'dkp-ld-breadcrumb',
          type: 'application/ld+json',
          innerHTML: JSON.stringify(breadcrumbJsonLd)
        }
      ]
    }
  })
}