// app/composables/useShop.ts
import { useState, computed } from '#imports'

export type ShopCategory = 'api_pass' | 'vault_pro' | 'sponsored_ads'
export type BillingCycleType = 'monthly' | 'one_time'
export type AdCampaignModel = 'IMPRESSIONS' | 'CLICKS' | 'HYBRID'

export interface ShopProduct {
  id: string
  category: ShopCategory
  adModel?: AdCampaignModel
  title: string
  description: string
  price: number
  xpPrice?: number
  billingCycle: BillingCycleType
  version: string
  quotaLabel: string
  features: string[]
  badge?: string
  highlighted?: boolean
  salesCount: number
}

export const DKP_SHOP_CATALOG_V26: ShopProduct[] = [
  {
    id: 'sentinel-free-tier',
    category: 'api_pass',
    title: 'Sentinel Scan API — Piano Free',
    description: 'Inizia subito senza carta di credito: chiave API dkp_live_... con 1.000 richieste al mese per testare Sentinel Scan e gli endpoint DKP.',
    price: 0,
    billingCycle: 'monthly',
    version: 'v2.8.0-PURE-SQL-NEXT',
    quotaLabel: '1.000 Richieste / mese • Gratis',
    features: [
      'Chiave API dkp_live_... attiva subito dopo la registrazione',
      'Nessuna carta di credito richiesta',
      'Rate limit 100 req/ora • Reset mensile automatico',
      'Upgrade istantaneo a Pro quando superi la quota'
    ],
    badge: 'GRATIS',
    highlighted: false,
    salesCount: 0
  },
  {
    id: 'sentinel-saas-pro',
    category: 'api_pass',
    title: 'Sentinel Scan SaaS — Pro',
    description: 'Chiave API dkp_live_... con quota estesa per Sentinel Scan SAST + AI audit e attestazione Scan Attestation SHA-256.',
    price: 19,
    xpPrice: 2500,
    billingCycle: 'monthly',
    version: 'v2.8.0-PURE-SQL-NEXT',
    quotaLabel: '50.000 Scan / mese',
    features: [
      'Attivazione immediata su chiave API dkp_live_...',
      'Scan Attestation SHA-256 su n/blockchain-vault',
      'Rinnovo mensile • Disdetta in 1 clic dalla dashboard',
      'A quota esaurita: upgrade o credit pack senza blocco dati'
    ],
    badge: 'PIÙ SCELTO',
    highlighted: true,
    salesCount: 64
  },
  {
    id: 'openui-bemyagent-saas',
    category: 'api_pass',
    title: 'OpenUI Studio + BEMYAGENT SaaS',
    description: 'Crea interfacce e agenti AI per i tuoi progetti senza partire da zero: descrivi cosa ti serve e ottieni una base pronta da rifinire.',
    price: 39,
    xpPrice: 5000,
    billingCycle: 'monthly',
    version: 'v2.8.0-PURE-SQL-NEXT',
    quotaLabel: '250.000 Req + BEMYAGENT',
    features: [
      'OpenUI Studio + SDK @devkernelpulse/sdk',
      'Workspace BEMYAGENT.md e tracce TTEV',
      'Rinnovo mensile • Disdetta in 1 clic dalla dashboard',
      'Attivazione immediata dopo conferma pagamento'
    ],
    badge: 'OPENUI + BEMYAGENT',
    highlighted: false,
    salesCount: 29
  },
  {
    id: 'sentinel-enterprise-saas',
    category: 'api_pass',
    title: 'Sentinel Scan — Enterprise',
    description: 'Quota dedicata ad alto volume per agenzie software e pipeline CI/CD multi-repository con priorità di esecuzione.',
    price: 99,
    xpPrice: 12000,
    billingCycle: 'monthly',
    version: 'v2.8.0-PURE-SQL-NEXT',
    quotaLabel: '1.000.000 Req / mese',
    features: [
      '1.000.000 chiamate API/mese su dkp_live_...',
      'Supporto prioritario via email (support@devkernelpulse.org)',
      'Rinnovo mensile • Disdetta in 1 clic dalla dashboard',
      'Ricevuta digitale e quietanza intestata su richiesta (non soggetta ad IVA)'
    ],
    badge: 'ENTERPRISE',
    highlighted: false,
    salesCount: 8
  },
  {
    id: 'vault-safety-pack',
    category: 'vault_pro',
    title: 'Proof of Safety Credit Pack',
    description: 'Crediti una tantum per scansioni Sentinel e notarizzazioni batch SHA-256 senza abbonamento ricorrente.',
    price: 29,
    xpPrice: 3500,
    billingCycle: 'one_time',
    version: 'v2.8.0-PURE-SQL-NEXT',
    quotaLabel: '25.000 Crediti Audit & Vault',
    features: [
      'Acquisto una tantum • Nessun rinnovo automatico',
      'Crediti senza scadenza mensile',
      'Verifica pubblica su n/blockchain-vault',
      'Attivazione istantanea dopo il pagamento'
    ],
    badge: 'UNA TANTUM',
    highlighted: false,
    salesCount: 42
  },
  {
    id: 'ads-impressions-15k',
    category: 'sponsored_ads',
    adModel: 'IMPRESSIONS',
    title: 'Campagna Visualizzazioni (15.000 Imp)',
    description: '15.000 visualizzazioni verificate nei widget developer del network (feed, nodi e articoli tecnici) con report in /user/ads.',
    price: 39,
    xpPrice: 4000,
    billingCycle: 'one_time',
    version: 'v2.8.0-PURE-SQL-NEXT',
    quotaLabel: '15.000 Visualizzazioni',
    features: [
      'Formati: Titolo (max 60 car.) + Tagline (max 140 car.) + URL HTTPS',
      'Attivazione entro 12h dalla verifica link • Erogazione fino a completamento',
      'Estensione automatica finché le 15.000 impressioni non sono raggiunte',
      'Telemetria in tempo reale in /user/ads (zero tracker esterni)'
    ],
    badge: 'ADS • IMPRESSIONI',
    highlighted: false,
    salesCount: 34
  },
  {
    id: 'ads-clicks-250',
    category: 'sponsored_ads',
    adModel: 'CLICKS',
    title: 'Campagna Click (250 Click Verificati)',
    description: '250 click unici verificati verso il tuo tool, repo GitHub o SaaS da pubblico developer italiano e internazionale.',
    price: 49,
    xpPrice: 5200,
    billingCycle: 'one_time',
    version: 'v2.8.0-PURE-SQL-NEXT',
    quotaLabel: '250 Click Verificati',
    features: [
      'Formati: Titolo + Descrizione breve + CTA + URL di destinazione',
      'Attivazione entro 12h • Campagna attiva fino al raggiungimento dei 250 click',
      'Report CTR e click in tempo reale su /user/ads',
      'Pagamento una tantum senza rinnovo automatico'
    ],
    badge: 'ADS • CLICK',
    highlighted: false,
    salesCount: 28
  },
  {
    id: 'ads-hybrid-pack',
    category: 'sponsored_ads',
    adModel: 'HYBRID',
    title: 'Campagna Ibrida (30k Imp + 400 Click)',
    description: 'Combinazione di 30.000 visualizzazioni e 400 click verificati su tutte le superfici editoriali e tecniche di DevKernelPulse.',
    price: 79,
    xpPrice: 8000,
    billingCycle: 'one_time',
    version: 'v2.8.0-PURE-SQL-NEXT',
    quotaLabel: '30.000 Imp + 400 Click',
    features: [
      'Presenza prioritaria su Feed, Nodi e pagine Docs',
      'Erogazione garantita fino al completamento di entrambe le soglie',
      'Dashboard dedicata con export metriche in /user/ads',
      'Pagamento una tantum senza rinnovo automatico'
    ],
    badge: 'ADS • IBRIDO',
    highlighted: false,
    salesCount: 47
  }
]

export function useShop() {
  const products = useState<ShopProduct[]>('dkp_shop_products_v28', () => [...DKP_SHOP_CATALOG_V26])
  const loading = useState<boolean>('dkp_shop_loading', () => false)

  const apiPassProducts = computed(() => products.value.filter(p => p.category === 'api_pass'))
  const vaultProducts = computed(() => products.value.filter(p => p.category === 'vault_pro'))
  const adsProducts = computed(() => products.value.filter(p => p.category === 'sponsored_ads'))

  async function fetchProducts() {
    loading.value = true
    try {
      const res: any = await $fetch('/api/shop/products')
      const list = res?.data ?? res
      if (Array.isArray(list) && list.length > 0) {
        const freeItem = DKP_SHOP_CATALOG_V26[0]
        const hasFree = list.some((i: any) => i.id === 'sentinel-free-tier' || Number(i.price) === 0)
        products.value = hasFree ? list : [freeItem, ...list]
      }
    } catch {
      // Mantiene il catalogo v2.8.0-PURE-SQL-NEXT di default
    } finally {
      loading.value = false
    }
  }

  function addProduct(product: Omit<ShopProduct, 'id' | 'salesCount'>) {
    products.value.push({
      ...product,
      id: 'dkp-' + Date.now(),
      salesCount: 0
    })
  }

  function removeProduct(id: string) {
    products.value = products.value.filter(p => p.id !== id)
  }

  return {
    products,
    apiPassProducts,
    vaultProducts,
    adsProducts,
    loading,
    fetchProducts,
    addProduct,
    removeProduct
  }
}