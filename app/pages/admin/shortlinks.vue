<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import DkpAdminShell from '~/components/admin/DkpAdminShell.vue'

definePageMeta({
  middleware: 'admin-only'
})

interface ShortLinkItem {
  id: number
  slug: string
  targetUrl: string
  category: string
  label: string
  isAffiliate: boolean
  clicksCount: number
  isActive: boolean
  updatedAt?: string
}

const isLoading = ref(true)
const isSaving = ref(false)
const statusMsg = ref('')
const errorMsg = ref('')
const copiedSlug = ref('')

const links = ref<ShortLinkItem[]>([])
const blogPosts = ref<Array<{ slug: string; title: string; url: string }>>([])
const forumThreads = ref<Array<{ id: number; title: string; url: string }>>([])

const sourceType = ref<'blog' | 'forum' | 'custom'>('blog')
const selectedBlogSlug = ref('')
const selectedThreadId = ref<number | ''>('')
const socialChannel = ref<'none' | 'instagram' | 'facebook' | 'linkedin' | 'x' | 'newsletter'>('instagram')
const appendChannelSuffix = ref(true)

const baseTargetUrl = ref('https://devkernelpulse.org/')
const customSlug = ref('')
const linkLabel = ref('')

const socialPresets: Record<string, { label: string; suffix: string; source: string; medium: string }> = {
  none: { label: 'Nessun UTM (Link diretto)', suffix: '', source: '', medium: '' },
  instagram: { label: 'Instagram (Bio / Post / Reel)', suffix: 'ig', source: 'instagram', medium: 'social' },
  facebook: { label: 'Facebook (Pagina / Gruppi)', suffix: 'fb', source: 'facebook', medium: 'social' },
  linkedin: { label: 'LinkedIn (Post / Profilo)', suffix: 'li', source: 'linkedin', medium: 'social' },
  x: { label: 'X / Twitter', suffix: 'x', source: 'x', medium: 'social' },
  newsletter: { label: 'Newsletter Brevo', suffix: 'nl', source: 'newsletter', medium: 'email' }
}

const builtinLinks = [
  { slug: 'ig', label: 'Bio Instagram -> Home Launch API', targetUrl: 'https://devkernelpulse.org/?utm_source=instagram&utm_medium=social&utm_campaign=launch_api' },
  { slug: 'fb', label: 'Bio Facebook -> Home Launch API', targetUrl: 'https://devkernelpulse.org/?utm_source=facebook&utm_medium=social&utm_campaign=launch_api' },
  { slug: 'li', label: 'Bio LinkedIn -> Home Launch API', targetUrl: 'https://devkernelpulse.org/?utm_source=linkedin&utm_medium=social&utm_campaign=launch_api' },
  { slug: 'shield', label: 'Demo Live Sentinel AI Prompt Shield', targetUrl: 'https://devkernelpulse.org/tools/sentinel-scan?utm_source=social&utm_medium=organic&utm_campaign=sentinel_shield' },
  { slug: 'free', label: 'Registrazione Gratuita API Key', targetUrl: 'https://devkernelpulse.org/login?mode=register&plan=free&redirect=/user/dashboard?tab=api' }
]

function slugifyShort(text: string): string {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 42)
}

function applyBlogSelection() {
  const found = blogPosts.value.find((b) => b.slug === selectedBlogSlug.value)
  if (!found) return
  baseTargetUrl.value = found.url
  linkLabel.value = `Blog: ${found.title}`
  const shortBase = slugifyShort(found.slug).split('-').slice(0, 4).join('-')
  const suffix = appendChannelSuffix.value && socialPresets[socialChannel.value]?.suffix ? `-${socialPresets[socialChannel.value].suffix}` : ''
  customSlug.value = `${shortBase}${suffix}`
}

function applyForumSelection() {
  const found = forumThreads.value.find((t) => Number(t.id) === Number(selectedThreadId.value))
  if (!found) return
  baseTargetUrl.value = found.url
  linkLabel.value = `Forum: ${found.title}`
  const shortBase = slugifyShort(found.title).split('-').slice(0, 3).join('-') || `thread-${found.id}`
  const suffix = appendChannelSuffix.value && socialPresets[socialChannel.value]?.suffix ? `-${socialPresets[socialChannel.value].suffix}` : ''
  customSlug.value = `${shortBase}-${found.id}${suffix}`
}

function onChannelChange() {
  if (!customSlug.value.trim()) return
  const cleaned = customSlug.value.replace(/-(ig|fb|li|x|nl)$/, '')
  const suffix = appendChannelSuffix.value && socialPresets[socialChannel.value]?.suffix ? `-${socialPresets[socialChannel.value].suffix}` : ''
  customSlug.value = `${cleaned}${suffix}`
}

const finalComputedTargetUrl = computed(() => {
  const raw = baseTargetUrl.value.trim()
  if (!raw) return ''
  const preset = socialPresets[socialChannel.value]
  if (!preset || socialChannel.value === 'none') return raw
  try {
    const u = new URL(raw)
    u.searchParams.set('utm_source', preset.source)
    u.searchParams.set('utm_medium', preset.medium)
    u.searchParams.set('utm_campaign', sourceType.value === 'blog' ? 'blog_share' : sourceType.value === 'forum' ? 'forum_share' : 'dkp_social')
    return u.toString()
  } catch {
    return raw
  }
})

const previewShortUrl = computed(() => {
  const s = slugifyShort(customSlug.value)
  return s ? `https://devkernelpulse.org/go/${s}` : 'https://devkernelpulse.org/go/...'
})

async function loadShortLinks() {
  isLoading.value = true
  try {
    const res: any = await $dkpAdmin('/api/admin/short-links')
    links.value = Array.isArray(res?.links) ? res.links : []
    blogPosts.value = Array.isArray(res?.blogPosts) ? res.blogPosts : []
    forumThreads.value = Array.isArray(res?.forumThreads) ? res.forumThreads : []

    if (blogPosts.value.length > 0 && !selectedBlogSlug.value) {
      selectedBlogSlug.value = blogPosts.value[0].slug
      applyBlogSelection()
    }
  } catch (err: any) {
    errorMsg.value = err?.data?.statusMessage || 'Errore caricamento short-link.'
  } finally {
    isLoading.value = false
  }
}

async function createAndCopyShortLink() {
  errorMsg.value = ''
  statusMsg.value = ''
  const cleanSlug = slugifyShort(customSlug.value)
  if (!cleanSlug || cleanSlug.length < 2) {
    errorMsg.value = 'Inserisci uno slug valido (almeno 2 caratteri).'
    return
  }
  if (!finalComputedTargetUrl.value.startsWith('http')) {
    errorMsg.value = 'Inserisci un URL di destinazione valido.'
    return
  }

  isSaving.value = true
  try {
    const res: any = await $dkpAdmin('/api/admin/short-links', {
      method: 'POST',
      body: {
        slug: cleanSlug,
        targetUrl: finalComputedTargetUrl.value,
        label: linkLabel.value.trim() || cleanSlug,
        category: sourceType.value,
        isAffiliate: finalComputedTargetUrl.value.includes('amazon.') || finalComputedTargetUrl.value.includes('amzn.')
      }
    })

    const shortUrl = res?.shortUrl || `https://devkernelpulse.org/go/${cleanSlug}`
    if (typeof navigator !== 'undefined') {
      await navigator.clipboard.writeText(shortUrl).catch(() => {})
    }
    copiedSlug.value = cleanSlug
    setTimeout(() => { copiedSlug.value = '' }, 2500)
    statusMsg.value = `Link corto creato e copiato negli appunti: ${shortUrl}`
    await loadShortLinks()
  } catch (err: any) {
    errorMsg.value = err?.data?.statusMessage || err?.message || 'Errore salvataggio short-link.'
  } finally {
    isSaving.value = false
  }
}

async function copyShortUrl(slug: string) {
  const full = `https://devkernelpulse.org/go/${slug}`
  if (typeof navigator !== 'undefined') {
    await navigator.clipboard.writeText(full).catch(() => {})
  }
  copiedSlug.value = slug
  setTimeout(() => { copiedSlug.value = '' }, 2000)
}

async function toggleLinkActive(item: ShortLinkItem) {
  try {
    await $dkpAdmin('/api/admin/short-links', {
      method: 'POST',
      body: {
        slug: item.slug,
        targetUrl: item.targetUrl,
        label: item.label,
        category: item.category,
        isAffiliate: item.isAffiliate,
        isActive: !item.isActive
      }
    })
    await loadShortLinks()
  } catch {}
}

async function deleteLink(slug: string) {
  try {
    await $dkpAdmin(`/api/admin/short-links?slug=${encodeURIComponent(slug)}`, {
      method: 'DELETE'
    })
    await loadShortLinks()
  } catch {}
}

onMounted(loadShortLinks)
</script>

<template>
  <DkpAdminShell
    title="Short-Link & Social UTM Studio"
    subtitle="Accorcia articoli del Blog, thread del Forum Nodes e campagne Social su devkernelpulse.org/go/<slug> con tracciamento click."
    badge="DKP GROWTH ENGINE • SHORTENER & UTM"
    seo-title="Admin Short-Link & Social UTM — DevKernelPulse"
  >
    <template #actions>
      <button
        type="button"
        @click="loadShortLinks"
        :disabled="isLoading"
        class="px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-extrabold border-none cursor-pointer"
      >
        {{ isLoading ? 'Aggiornamento...' : 'Aggiorna Statistiche' }}
      </button>
    </template>

    <!-- GENERATORE RAPIDO -->
    <section class="bg-dkp-card/95 border border-cyan-500/35 rounded-2xl p-5 sm:p-6 card-glow space-y-5">
      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div class="flex flex-wrap gap-2 font-mono text-xs">
          <button
            type="button"
            @click="sourceType = 'blog'; applyBlogSelection()"
            :class="[
              'px-3.5 py-2 rounded-xl font-bold cursor-pointer border',
              sourceType === 'blog'
                ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                : 'bg-[#050914] border-slate-800 text-slate-400 hover:text-white'
            ]"
          >
            📰 Articolo Blog ({{ blogPosts.length }})
          </button>
          <button
            type="button"
            @click="sourceType = 'forum'; if (forumThreads.length && !selectedThreadId) selectedThreadId = forumThreads[0].id; applyForumSelection()"
            :class="[
              'px-3.5 py-2 rounded-xl font-bold cursor-pointer border',
              sourceType === 'forum'
                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                : 'bg-[#050914] border-slate-800 text-slate-400 hover:text-white'
            ]"
          >
            💬 Thread Forum Nodes ({{ forumThreads.length }})
          </button>
          <button
            type="button"
            @click="sourceType = 'custom'; baseTargetUrl = 'https://devkernelpulse.org/'; customSlug = ''; linkLabel = ''"
            :class="[
              'px-3.5 py-2 rounded-xl font-bold cursor-pointer border',
              sourceType === 'custom'
                ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                : 'bg-[#050914] border-slate-800 text-slate-400 hover:text-white'
            ]"
          >
            🔗 URL Libero / Affiliazione
          </button>
        </div>

        <div class="font-mono text-xs text-cyan-300 bg-[#050914] border border-slate-800 px-3 py-1.5 rounded-xl">
          Preview: <strong>{{ previewShortUrl }}</strong>
        </div>
      </div>

      <!-- SELETTORE CONTENUTO (BLOG O FORUM) -->
      <div v-if="sourceType === 'blog'" class="space-y-1.5 font-mono text-xs">
        <label class="text-slate-400 font-bold block">Seleziona articolo del Blog da condividere:</label>
        <select
          v-model="selectedBlogSlug"
          @change="applyBlogSelection"
          class="w-full bg-[#050914] border border-slate-700 focus:border-amber-400 text-white px-3.5 py-2.5 rounded-xl outline-none cursor-pointer"
        >
          <option v-for="b in blogPosts" :key="b.slug" :value="b.slug">
            {{ b.title }} (/blog/{{ b.slug }})
          </option>
        </select>
      </div>

      <div v-if="sourceType === 'forum'" class="space-y-1.5 font-mono text-xs">
        <label class="text-slate-400 font-bold block">Seleziona thread del Forum (DKP Nodes) da condividere:</label>
        <select
          v-model="selectedThreadId"
          @change="applyForumSelection"
          class="w-full bg-[#050914] border border-slate-700 focus:border-emerald-400 text-white px-3.5 py-2.5 rounded-xl outline-none cursor-pointer"
        >
          <option v-for="t in forumThreads" :key="t.id" :value="t.id">
            #{{ t.id }} — {{ t.title }}
          </option>
        </select>
      </div>

      <!-- CONFIGURAZIONE SLUG & CANALE SOCIAL UTM -->
      <div class="grid grid-cols-1 md:grid-cols-12 gap-4 font-mono text-xs">
        <div class="md:col-span-4 space-y-1.5">
          <label class="text-slate-400 font-bold block">Slug breve (/go/...)</label>
          <input
            v-model="customSlug"
            type="text"
            placeholder="es. neon-db-ig"
            class="w-full bg-[#050914] border border-slate-700 focus:border-cyan-400 text-cyan-300 font-bold px-3.5 py-2.5 rounded-xl outline-none box-border"
          />
        </div>

        <div class="md:col-span-4 space-y-1.5">
          <label class="text-slate-400 font-bold block">Canale Social (UTM Auto)</label>
          <select
            v-model="socialChannel"
            @change="onChannelChange"
            class="w-full bg-[#050914] border border-slate-700 focus:border-purple-400 text-white px-3.5 py-2.5 rounded-xl outline-none cursor-pointer"
          >
            <option v-for="(preset, key) in socialPresets" :key="key" :value="key">
              {{ preset.label }}
            </option>
          </select>
        </div>

        <div class="md:col-span-4 space-y-1.5">
          <label class="text-slate-400 font-bold block">Etichetta interna</label>
          <input
            v-model="linkLabel"
            type="text"
            placeholder="Nome campagna o titolo"
            class="w-full bg-[#050914] border border-slate-700 focus:border-cyan-400 text-slate-200 px-3.5 py-2.5 rounded-xl outline-none box-border"
          />
        </div>
      </div>

      <div class="space-y-1.5 font-mono text-xs">
        <div class="flex items-center justify-between">
          <label class="text-slate-400 font-bold">URL di destinazione finale (con parametri UTM):</label>
          <label class="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer">
            <input v-model="appendChannelSuffix" @change="onChannelChange" type="checkbox" class="accent-cyan-400" />
            <span>Aggiungi suffisso canale (-ig, -fb, -li) allo slug</span>
          </label>
        </div>
        <input
          v-model="baseTargetUrl"
          type="text"
          class="w-full bg-[#050914] border border-slate-800 text-slate-300 px-3.5 py-2 rounded-xl outline-none box-border"
        />
        <div v-if="socialChannel !== 'none'" class="text-[11px] text-emerald-300 break-all bg-black/30 px-3 py-1.5 rounded-lg border border-slate-800">
          Target finale: {{ finalComputedTargetUrl }}
        </div>
      </div>

      <div v-if="errorMsg" class="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 font-mono text-xs">
        {{ errorMsg }}
      </div>
      <div v-if="statusMsg" class="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 font-mono text-xs">
        {{ statusMsg }}
      </div>

      <div class="flex justify-end">
        <button
          type="button"
          :disabled="isSaving"
          @click="createAndCopyShortLink"
          class="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-400 hover:opacity-95 text-slate-950 font-mono font-extrabold text-xs border-none cursor-pointer disabled:opacity-50"
        >
          {{ isSaving ? 'Salvataggio...' : '⚡ Genera & Copia Link Corto' }}
        </button>
      </div>
    </section>

    <!-- ELENCO SHORT-LINK DINAMICI & CLICK -->
    <section class="bg-dkp-card/95 border border-dkp-border rounded-2xl p-5 sm:p-6 card-glow space-y-4 font-mono">
      <div class="flex items-center justify-between">
        <h2 class="text-base font-extrabold text-white m-0">Link Corti Attivi ({{ links.length }})</h2>
        <span class="text-xs text-slate-400">Click totali tracciati su Neon DB</span>
      </div>

      <div v-if="links.length === 0" class="text-xs text-slate-400 py-4">
        Nessuno short-link personalizzato ancora salvato. Usa il generatore qui sopra per creare il primo link da condividere sui social!
      </div>

      <div v-else class="overflow-x-auto">
        <table class="w-full text-left border-collapse text-xs">
          <thead>
            <tr class="border-b border-slate-800 text-slate-400 text-[10px] uppercase">
              <th class="py-2.5 pr-3">Short URL</th>
              <th class="py-2.5 pr-3">Etichetta &amp; Destinazione</th>
              <th class="py-2.5 pr-3">Tipo</th>
              <th class="py-2.5 pr-3">Click</th>
              <th class="py-2.5 text-right">Azioni</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in links" :key="item.slug" class="border-b border-slate-800/70 hover:bg-white/[0.02]">
              <td class="py-3 pr-3 font-bold text-cyan-300 whitespace-nowrap">
                /go/{{ item.slug }}
              </td>
              <td class="py-3 pr-3 max-w-md">
                <div class="text-white font-sans font-bold truncate">{{ item.label }}</div>
                <div class="text-[10px] text-slate-400 truncate">{{ item.targetUrl }}</div>
              </td>
              <td class="py-3 pr-3">
                <span class="px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px] uppercase">
                  {{ item.category }}
                </span>
              </td>
              <td class="py-3 pr-3 font-extrabold text-emerald-400 text-sm">
                {{ item.clicksCount }}
              </td>
              <td class="py-3 text-right whitespace-nowrap space-x-1.5">
                <button
                  type="button"
                  @click="copyShortUrl(item.slug)"
                  class="px-2.5 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/35 text-cyan-200 border border-cyan-500/40 text-[11px] font-bold cursor-pointer"
                >
                  {{ copiedSlug === item.slug ? 'Copiato!' : 'Copia URL' }}
                </button>
                <a
                  :href="`/go/${item.slug}`"
                  target="_blank"
                  rel="noopener"
                  class="inline-block px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-[11px] font-bold no-underline"
                >
                  Apri
                </a>
                <button
                  type="button"
                  @click="toggleLinkActive(item)"
                  class="px-2 py-1 rounded-lg bg-slate-800 text-amber-300 border border-slate-700 text-[10px] cursor-pointer"
                >
                  {{ item.isActive ? 'Pausa' : 'Attiva' }}
                </button>
                <button
                  type="button"
                  @click="deleteLink(item.slug)"
                  class="px-2 py-1 rounded-lg bg-rose-500/15 text-rose-300 border border-rose-500/35 text-[10px] cursor-pointer"
                >
                  Elimina
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- SHORTCUT NATIVI BIO SOCIAL -->
    <section class="bg-dkp-card/95 border border-dkp-border rounded-2xl p-5 card-glow space-y-3 font-mono text-xs">
      <h3 class="text-sm font-extrabold text-white m-0">Shortcut Social Preconfigurati (Sempre Attivi)</h3>
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        <div
          v-for="b in builtinLinks"
          :key="b.slug"
          class="bg-[#050914] border border-slate-800 rounded-xl p-3 flex items-center justify-between gap-2"
        >
          <div class="min-w-0">
            <div class="text-cyan-300 font-bold">devkernelpulse.org/go/{{ b.slug }}</div>
            <div class="text-[10px] text-slate-400 truncate">{{ b.label }}</div>
          </div>
          <button
            type="button"
            @click="copyShortUrl(b.slug)"
            class="shrink-0 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-[10px] font-bold cursor-pointer"
          >
            {{ copiedSlug === b.slug ? 'Copiato!' : 'Copia' }}
          </button>
        </div>
      </div>
    </section>
  </DkpAdminShell>
</template>