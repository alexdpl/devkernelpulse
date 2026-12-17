// server/utils/shopCatalog.ts
export interface ServerCatalogItem {
  name: string
  amountEur: number
  mode: 'subscription' | 'payment'
  xpAmount?: number
}

export const SERVER_PLAN_PRICES_EUR: Record<string, ServerCatalogItem> = {
  'sentinel-saas-pro': { name: 'Sentinel Scan SaaS - Pro', amountEur: 19, mode: 'subscription' },
  'openui-bemyagent-saas': { name: 'OpenUI Studio + BEMYAGENT SaaS', amountEur: 39, mode: 'subscription' },
  'vault-safety-pack': { name: 'Proof of Safety Credit Pack', amountEur: 29, mode: 'payment' },
  'sentinel-enterprise-saas': { name: 'Sentinel Scan — Enterprise', amountEur: 99, mode: 'subscription' },
  'ads-impressions-15k': { name: 'Campagna Visualizzazioni (15.000 Imp)', amountEur: 39, mode: 'payment' },
  'ads-clicks-250': { name: 'Campagna Click (250 Click Verificati)', amountEur: 49, mode: 'payment' },
  'ads-hybrid-pack': { name: 'Campagna Ibrida (30k Imp + 400 Click)', amountEur: 79, mode: 'payment' },
  'ads-feed-boost': { name: 'DKP Sponsored Ads - Tech Feed & Nodes', amountEur: 49, mode: 'payment' },
  'dkp-api-sentinel-trinity': { name: 'Sentinel Scan SaaS - Pro', amountEur: 19, mode: 'subscription' },
  'dkp-api-vault-notary': { name: 'Proof of Safety Credit Pack', amountEur: 29, mode: 'payment' },
  'dkp-ads-starter': { name: 'DKP Sponsored Ads - Tech Feed & Nodes', amountEur: 49, mode: 'payment' },
  'xp-pack-500': { name: 'Starter Kernel Pack (500 XP + 50 $PULSE)', amountEur: 4.99, mode: 'payment', xpAmount: 500 },
  'xp-pack-1500': { name: 'Builder Surge Pack (1.650 XP + 200 $PULSE)', amountEur: 12.99, mode: 'payment', xpAmount: 1650 },
  'pulse-pack-500': { name: 'Bounty & Ads Vault (500 $PULSE + 250 XP)', amountEur: 19.99, mode: 'payment', xpAmount: 250 },
  'xp-pack-5000': { name: 'Architect Core Pack (5.750 XP + 750 $PULSE)', amountEur: 34.99, mode: 'payment', xpAmount: 5750 },
  'xp-pack-15000': { name: 'S-Tier Sovereign Pack (18.000 XP + 2.500 $PULSE)', amountEur: 89, mode: 'payment', xpAmount: 18000 }
}