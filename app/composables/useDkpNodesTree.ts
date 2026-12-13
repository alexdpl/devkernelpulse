// app/composables/useDkpNodesTree.ts
import { computed, type Ref } from "vue"

export interface DkpSubNode {
  id: number
  name: string
  slug: string
  icon: string
  color: string
  category?: string
  parentId?: number | null
  subscribersCount: number
  postsCount: number
  description?: string
}

export interface DkpCategoryGroup {
  key: string
  label: string
  icon: string
  accent: string
  description: string
  nodes: DkpSubNode[]
  totalPosts: number
  totalSubscribers: number
}

const MACRO_CATEGORIES: Omit<DkpCategoryGroup, "nodes" | "totalPosts" | "totalSubscribers">[] = [
  { key: "dkp-ecosystem", label: "DKP Ecosystem & Meta", icon: "⚡", accent: "emerald", description: "Annunci ufficiali, Kernel v2.8, CLI, API Gateway e feedback community" },
  { key: "ai-ml", label: "AI, LLM & Neural Agents", icon: "🧠", accent: "purple", description: "Modelli linguistici, RAG, agenti autonomi, inference e computer vision" },
  { key: "systems-kernel", label: "Systems, Linux & Low-Level", icon: "🐧", accent: "sky", description: "Kernel Linux, Rust, C/C++, Zig, networking, compilatori e hardware" },
  { key: "web-fullstack", label: "Web, Frontend & Full-Stack", icon: "🌐", accent: "cyan", description: "Nuxt, Vue, TypeScript, React, Edge rendering, UI/UX e performance" },
  { key: "cloud-devops-sec", label: "Cloud, DevOps & Cybersecurity", icon: "🛡️", accent: "rose", description: "Cloud Run, Kubernetes, Docker, Cloudflare WAF, Zero-Trust e pentesting" },
  { key: "data-databases", label: "Data, Pure SQL & Distributed", icon: "🗄️", accent: "amber", description: "PostgreSQL, NeonDB, streaming eventi, big data e motori analitici" },
  { key: "web3-crypto-oss", label: "Open Source, Crypto & Career", icon: "🚀", accent: "teal", description: "Crittografia, protocolli decentralizzati, bounties, startup e lavoro tech" }
]

function classifyNode(node: DkpSubNode): string {
  const rawCat = (node.category || "").toLowerCase()
  const haystack = `${rawCat}${node.slug} ${node.name}`.toLowerCase()
  if (/(dkp|devkernel|pulse|meta|announc|bount|feedback|talk)/.test(haystack)) return "dkp-ecosystem"
  if (/(ai|llm|gpt|claude|neural|ml|machine|deep|agent|rag|pytorch|tensor|vision|nlp)/.test(haystack)) return "ai-ml"
  if (/(linux|kernel|rust|cpp|c\+\+|zig|asm|os|embedded|wasm|compiler|hardware|riscv|arm)/.test(haystack)) return "systems-kernel"
  if (/(web|nuxt|vue|react|ts|typescript|js|javascript|css|tailwind|html|node|deno|bun|frontend|backend|api)/.test(haystack)) return "web-fullstack"
  if (/(cloud|gcp|aws|azure|docker|k8s|kubernetes|devops|sec|cyber|waf|sentinel|linux-sec|net|infra|ci|cd)/.test(haystack)) return "cloud-devops-sec"
  if (/(sql|postgres|neon|db|data|redis|kafka|duckdb|clickhouse|analytics|etl|storage)/.test(haystack)) return "data-databases"
  return "web3-crypto-oss"
}

export function useDkpNodesTree(rawNodes: Ref<DkpSubNode[]>, searchFilter?: Ref<string>) {
  const categoryTree = computed<DkpCategoryGroup[]>(() => {
    const query = (searchFilter?.value || "").trim().toLowerCase()
    const buckets = new Map<string, DkpSubNode[]>()
    for (const cat of MACRO_CATEGORIES) {
      buckets.set(cat.key, [])
    }
    for (const node of rawNodes.value) {
      if (query) {
        const match = node.name.toLowerCase().includes(query) || node.slug.toLowerCase().includes(query) || (node.description || "").toLowerCase().includes(query)
        if (!match) continue
      }
      const targetKey = classifyNode(node)
      buckets.get(targetKey)?.push(node)
    }
    return MACRO_CATEGORIES.map((cat) => {
      const nodes = (buckets.get(cat.key) || []).sort((a, b) => (b.postsCount || 0) - (a.postsCount || 0))
      return {
        ...cat,
        nodes,
        totalPosts: nodes.reduce((acc, n) => acc + (n.postsCount || 0), 0),
        totalSubscribers: nodes.reduce((acc, n) => acc + (n.subscribersCount || 0), 0)
      }
    }).filter((group) => !query || group.nodes.length > 0)
  })
  return { macroCategories: MACRO_CATEGORIES, categoryTree }
}
