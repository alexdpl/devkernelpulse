<!-- app/pages/nodes/n/[slug].vue -->
<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useRoute } from 'vue-router'
import DkpLayout from '~/components/DkpLayout.vue'
import DkpThreadCard from '~/components/nodes/DkpThreadCard.vue'
import DkpPagination from '~/components/nodes/DkpPagination.vue'
import DkpVaultLedgerView from '~/components/vault/DkpVaultLedgerView.vue'
import DkpNodesNavBar from '~/components/nodes/DkpNodesNavBar.vue'
import DkpRelatedBlogWidget from '~/components/widgets/DkpRelatedBlogWidget.vue'
import DkpRelatedNodesWidget from '~/components/widgets/DkpRelatedNodesWidget.vue'
import DkpAdStrip from '~/components/DkpAdStrip.vue'
import DkpAdsWidget from '~/components/ads/DkpAdsWidget.vue'
import DKPnodesRichEditor from '~/components/DKPnodesRichEditor.vue'
import { cleanNodeLabel, buildCategoryNodeTree } from '~/composables/useDkpNodes'

const route = useRoute()
const slug = computed(() => String(route.params.slug || 'general').toLowerCase().replace(/^(n\/)+/i, ''))
const { currentUser } = useAuthCore()

const THREADS_PER_PAGE = 10
const currentPage = ref(1)
const listTopRef = ref<HTMLElement | null>(null)
const localPosts = ref<any[]>([])

const isAdmin = computed(() => {
  const user: any = currentUser.value
  if (!user) return false
  const username = String(user.username || '').toLowerCase()
  const role = String(user.role || '').toLowerCase()
  return Boolean(user.isAdmin || user.is_admin || username === 'alexdpl' || role === 'admin')
})

const { data: nodesRes } = await useFetch<any>('/api/nodes', {
  key: 'dkp-nodes-catalog-n',
  dedupe: 'defer',
  transform: (res: any) => ({
    data: Array.isArray(res?.data)
      ? res.data.map((n: any) => {
          const cleanS = String(n.slug || '').toLowerCase().replace(/^(n\/)+/i, '').trim()
          return {
            id: n.id,
            name: n.name,
            slug: n.slug,
            parentId: n.parentId ?? n.parent_id ?? null,
            parentName: n.parentName ?? null,
            category: n.category,
            postsCount: Number(n.postsCount ?? n.posts_count ?? 0),
            ...(cleanS === slug.value && n.description ? { description: n.description } : {})
          }
        })
      : []
  })
})
if (/^nn/i.test(slug.value)) {
  const cleanCandidate = slug.value.replace(/^nn/i, '')
  const catalog = Array.isArray(nodesRes.value?.data) ? nodesRes.value.data : []
  const normalizeSlug = (v: any) => String(v || '').toLowerCase().replace(/^(n\/)+/i, '').trim()
  const rawExists = catalog.some((n: any) => normalizeSlug(n.slug) === slug.value)
  const cleanExists = Boolean(cleanCandidate) && catalog.some((n: any) => normalizeSlug(n.slug) === cleanCandidate)
  if (!rawExists && cleanExists) {
    await navigateTo(
      { path: `/nodes/n/${encodeURIComponent(cleanCandidate)}`, query: route.query, hash: route.hash },
      { redirectCode: 301, replace: true }
    )
  }
}
const { data: postsRes, pending, refresh } = await useAsyncData<any>(
  () => `dkp-node-n-posts-${slug.value}`,
  () => $fetch('/api/nodes/posts', { query: { nodeSlug: slug.value, limit: 15 } }),
  {
    dedupe: 'defer',
    transform: (res: any) => {
      const trimList = (arr: any[]) =>
        arr.map((p: any) => ({
          ...p,
          content:
            typeof p.content === 'string' && p.content.length > 220
              ? p.content.slice(0, 220) + '...'
              : p.content
        }))
      return {
        data: Array.isArray(res?.data) ? trimList(res.data) : [],
        posts: Array.isArray(res?.posts) ? trimList(res.posts) : undefined
      }
    }
  }
)

watch(
  () => postsRes.value,
  (val) => {
    const raw = val?.data || val?.posts || []
    localPosts.value = raw.map((item: any) => ({
      ...item,
      isLocked: Boolean(item.isLocked ?? item.is_locked)
    }))
  },
  { immediate: true }
)

const allNodes = computed<any[]>(() => nodesRes.value?.data || [])
const isEditorOpen = ref(false)
const nodeTree = computed(() => buildCategoryNodeTree(allNodes.value))
const loadNodeData = async () => { await refresh() }

const currentNode = computed(() => {
  const found = allNodes.value.find((n: any) => String(n.slug || '').toLowerCase().replace(/^(n\/)+/i, '').trim() === slug.value)
  if (found) {
    return {
      ...found,
      name: cleanNodeLabel(found.name || found.slug),
      category: found.parentName || found.category || 'DKP Ecosystem & Core'
    }
  }
  return {
    name: slug.value.replace(/-/g, ' ').toUpperCase(),
    slug: slug.value,
    category: 'DKP Ecosystem & Core',
    description: 'Nodo tematico tecnico e discussioni notarizzate su DevKernelPulse.'
  }
})

const searchQ = ref('')

watch(searchQ, () => {
  currentPage.value = 1
})

const filteredPosts = computed(() => {
  const q = searchQ.value.toLowerCase().trim()
  if (!q) return localPosts.value
  return localPosts.value.filter(
    (p: any) =>
      String(p.title || '').toLowerCase().includes(q) ||
      String(p.content || '').toLowerCase().includes(q)
  )
})

const paginatedPosts = computed(() => {
  const start = (currentPage.value - 1) * THREADS_PER_PAGE
  return filteredPosts.value.slice(start, start + THREADS_PER_PAGE)
})

function onPageChange(newPage: number) {
  currentPage.value = newPage
  if (import.meta.client && listTopRef.value) {
    listTopRef.value.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
}

async function handleToggleLock(thread: any) {
  const numericId = String(thread.id || '').replace(/\D+/g, '')
  if (!numericId) return
  const currentLocked = Boolean(thread.isLocked ?? thread.is_locked)
  const nextLocked = !currentLocked
  thread._locking = true
  try {
    const res: any = await $fetch(`/api/nodes/posts/${numericId}/close`, {
      method: 'PATCH',
      body: { isLocked: nextLocked }
    })
    if (res?.success) {
      thread.isLocked = Boolean(res.isLocked)
      thread.is_locked = Boolean(res.isLocked)
    }
  } catch (err) {
    console.error('[DKP Node Slug] Errore chiusura/riapertura thread:', err)
  } finally {
    thread._locking = false
  }
}

const seoTitle = computed(() => `n/${currentNode.value.slug} \u2014 ${currentNode.value.name} | DKP Talks Hub`)
const seoDescription = computed(() => currentNode.value.description || 'Discussioni tecniche e thread verificati con SHA-256 Vault.')

useDkpSeo({
  title: seoTitle,
  description: seoDescription,
  type: 'collection',
  canonicalPath: computed(() => `/nodes/n/${slug.value}`)
})

watch(slug, () => {
  currentPage.value = 1
})
</script>

<template>
  <DkpLayout
    :title="`n/${currentNode.slug}`"
    :subtitle="currentNode.description"
    :seo-title="seoTitle"
    :seo-description="seoDescription"
    :show-sidebar-ads="true"
  >
    <div class="space-y-5">
      <!-- BREADCRUMB GERARCHICA MACRO-NODO -> SUB-NODO -->
      <nav aria-label="Breadcrumb" class="bg-dkp-card/90 border border-dkp-border rounded-xl px-4 py-2.5 font-mono text-xs text-slate-400">
        <ol class="flex items-center gap-2 m-0 p-0 list-none flex-wrap">
          <li>
            <NuxtLink to="/" class="text-slate-400 hover:text-emerald-400 no-underline">Home</NuxtLink>
          </li>
          <li class="text-slate-600">/</li>
          <li>
            <NuxtLink to="/nodes" class="text-slate-300 hover:text-violet-300 no-underline">DKP Talks Hub</NuxtLink>
          </li>
          <li class="text-slate-600">/</li>
          <li>
            <NuxtLink
              :to="{ path: '/nodes', query: { group: currentNode.category } }"
              class="text-violet-300 hover:text-cyan-300 font-bold no-underline"
            >
              {{ /dkp\s*ecosystem/i.test(String(currentNode.category || '')) ? 'DKP Talks' : currentNode.category }}
            </NuxtLink>
          </li>
          <li class="text-slate-600">/</li>
          <li aria-current="page" class="text-emerald-400 font-bold">
            n/{{ currentNode.slug }}
          </li>
        </ol>
      </nav>

      <!-- NAVBAR RAPIDA 10 MACRO-NODI -->
      <DkpNodesNavBar :nodes="allNodes" @create-thread="navigateTo('/user/dashboard?tab=content&subtab=nodes&new=1')" />

      <!-- BLOCKCHAIN VAULT LEDGER UNIFICATO (3 SEZIONI FILTRABILI) -->
      <DkpVaultLedgerView v-if="slug === 'blockchain-vault'" />

      <!-- HEADER DEL NODO -->
      <div
        ref="listTopRef"
        class="scroll-mt-24 bg-dkp-card/95 border border-violet-500/35 rounded-2xl p-5 card-glow flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      >
        <div>
          <div class="font-mono text-xs text-violet-300 font-bold">
            {{ /dkp\s*ecosystem/i.test(String(currentNode.category || '')) ? 'DKP Talks' : currentNode.category }} &bull; /nodes/n/{{ currentNode.slug }}
          </div>
          <h1 class="text-xl sm:text-2xl font-extrabold text-white m-0 mt-1">{{ currentNode.name }}</h1>
        </div>

        <div class="flex items-center gap-2 flex-wrap">
          <input
            v-model="searchQ"
            type="text"
            placeholder="Filtra discussioni..."
            class="bg-dkp-bg border border-dkp-border text-white px-3.5 py-2 rounded-xl font-mono text-xs outline-none focus:border-violet-400"
          />
          <NuxtLink
            to="/user/dashboard?tab=content&subtab=nodes&new=1"
            class="px-3.5 py-2 rounded-xl bg-violet-500 hover:bg-violet-400 text-white font-mono text-xs font-extrabold no-underline whitespace-nowrap"
          >
            + Nuovo Thread
          </NuxtLink>
        </div>
      </div>

      <div v-if="pending && filteredPosts.length === 0" class="bg-dkp-card border border-dkp-border rounded-2xl p-8 text-center font-mono text-xs text-violet-400 animate-pulse">
        Caricamento thread del nodo n/{{ slug }}...
      </div>

      <div v-else-if="filteredPosts.length === 0" class="bg-dkp-card border border-dkp-border rounded-2xl p-8 text-center font-mono text-xs text-slate-300">
        Nessuna discussione attiva in n/{{ slug }}. Avvia un nuovo thread da
        <NuxtLink to="/user/dashboard?tab=content&subtab=nodes&new=1" class="text-cyan-400">Dashboard &rarr; Nodi</NuxtLink>.
      </div>

      <template v-else>
        <div class="space-y-3.5">
          <DkpThreadCard
            v-for="thread in paginatedPosts"
            :key="thread.id"
            :thread="thread"
            :can-moderate="isAdmin || Number(currentUser?.id || 0) === Number(thread.authorId ?? thread.author_id ?? 0)"
            @toggle-lock="handleToggleLock"
          />
        </div>

        <DkpPagination
          :current-page="currentPage"
          :total-items="filteredPosts.length"
          :per-page="THREADS_PER_PAGE"
          @update:current-page="onPageChange"
        />
      </template>
<!-- CIRCUITO DKP ADS + ACQUISTA SPAZIO (ORIZZONTALE) -->
      <DkpAdsWidget
        placement="feedInline"
        layout="horizontal"
        :limit="3"
        :show-advertise-link="true"
      />
      <DkpRelatedNodesWidget :current-slug="slug" />
      <DkpRelatedBlogWidget />
      <!-- 3. Circuito 2 (Orizzontale - 3 Libri / Approfondimenti dal Vault) -->
      <DkpAdStrip
        layout="horizontal"
        category-tag="BIBLIOGRAFIA TECNICA • LETTURE CORRELATE"
        :topic="String(currentNode?.name || '') + ' ' + String(currentNode?.description || '')"
        :tags="[String(currentNode?.slug || slug || '').trim()].filter(Boolean)"
      />
    </div>
	 <DKPnodesRichEditor v-if="isEditorOpen"
      :is-open="isEditorOpen"
      :categories="nodeTree.categories"
      :grouped-nodes="nodeTree.groupedNodes"
      :is-admin="isAdmin"
      @close="isEditorOpen = false"
      @published="async () => { isEditorOpen = false; await loadNodeData() }"
      @updated="async () => { isEditorOpen = false; await loadNodeData() }"
    />
  </DkpLayout>
</template>