<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import DkpAdminShell from '~/components/admin/DkpAdminShell.vue'

definePageMeta({
  middleware: 'admin-only'
})

type FolderKey = 'inbox' | 'starred' | 'sent' | 'spam' | 'archive' | 'trash'

interface MailMessage {
  id: number
  sender: string
  recipient: string
  subject: string
  body_text?: string
  body_html?: string
  direction: 'INBOUND' | 'OUTBOUND'
  folder: 'inbox' | 'spam' | 'sent' | 'archive' | 'trash'
  status: string
  is_read: boolean
  is_starred: boolean
  reply_to_id?: number | null
  sentinel_score: number
  sentinel_verdict: 'CLEAN' | 'SUSPICIOUS' | 'SPAM' | 'QUARANTINE' | 'VERIFIED_OUTBOUND'
  sentinel_reasons: string[]
  sentinel_agent: string
  created_at: string
}

interface FolderCounts {
  inbox: number
  spam: number
  sent: number
  archive: number
  trash: number
  starred: number
  unreadInbox: number
  unreadSpam: number
}

const activeFolder = ref<FolderKey>('inbox')
const searchQuery = ref('')
const mails = ref<MailMessage[]>([])
const selectedMail = ref<MailMessage | null>(null)
const isLoading = ref(true)
const isSending = ref(false)
const feedbackMsg = ref('')
const errorMsg = ref('')

const folderCounts = ref<FolderCounts>({
  inbox: 0,
  spam: 0,
  sent: 0,
  archive: 0,
  trash: 0,
  starred: 0,
  unreadInbox: 0,
  unreadSpam: 0
})

const showCompose = ref(false)
const composeForm = ref({
  from: 'alex@devkernelpulse.org',
  to: '',
  subject: '',
  body: '',
  replyToId: undefined as number | undefined
})

const folders = computed(() => [
  { key: 'inbox' as FolderKey, label: 'Posta in arrivo', badge: folderCounts.value.unreadInbox || folderCounts.value.inbox, highlight: folderCounts.value.unreadInbox > 0 },
  { key: 'starred' as FolderKey, label: 'Speciali', badge: folderCounts.value.starred, highlight: false },
  { key: 'sent' as FolderKey, label: 'Inviati', badge: folderCounts.value.sent, highlight: false },
  { key: 'spam' as FolderKey, label: 'Spam / Quarantena', badge: folderCounts.value.spam, highlight: folderCounts.value.spam > 0 },
  { key: 'archive' as FolderKey, label: 'Archivio', badge: folderCounts.value.archive, highlight: false },
  { key: 'trash' as FolderKey, label: 'Cestino', badge: folderCounts.value.trash, highlight: false }
])

function notify(msg: string, isError = false) {
  if (isError) {
    errorMsg.value = msg
    feedbackMsg.value = ''
  } else {
    feedbackMsg.value = msg
    errorMsg.value = ''
  }
  setTimeout(() => {
    feedbackMsg.value = ''
    errorMsg.value = ''
  }, 4000)
}

async function fetchMessages(keepSelection = false) {
  isLoading.value = true
  try {
    const params = new URLSearchParams()
    if (activeFolder.value === 'starred') {
      params.set('starred', 'true')
    } else {
      params.set('folder', activeFolder.value)
    }
    if (searchQuery.value.trim()) {
      params.set('search', searchQuery.value.trim())
    }
    params.set('_t', String(Date.now()))

    const res: any = await $dkpAdmin(`/api/admin/mail/messages?${params.toString()}`)
    if (res?.success) {
      mails.value = res.mails || []
      if (res.folderCounts) folderCounts.value = res.folderCounts
      if (keepSelection && selectedMail.value) {
        selectedMail.value = mails.value.find((m) => m.id === selectedMail.value?.id) || null
      } else {
        selectedMail.value = null
      }
    }
  } catch (err: any) {
    notify(err?.message || 'Errore caricamento casella', true)
  } finally {
    isLoading.value = false
  }
}

function selectFolder(key: FolderKey) {
  activeFolder.value = key
  selectedMail.value = null
  fetchMessages(false)
}

async function openMessage(mail: MailMessage) {
  selectedMail.value = mail
  if (!mail.is_read) {
    mail.is_read = true
    await $dkpAdmin('/api/admin/mail/actions', {
      method: 'POST',
      body: { action: 'markRead', ids: [mail.id], isRead: true }
    }).catch(() => {})
    await fetchMessages(true)
  }
}

async function moveMessage(ids: number[], targetFolder: 'inbox' | 'spam' | 'archive' | 'trash') {
  try {
    const res: any = await $dkpAdmin('/api/admin/mail/actions', {
      method: 'POST',
      body: { action: 'move', ids, folder: targetFolder }
    })
    if (res?.success) {
      const labels: Record<string, string> = {
        inbox: 'Ripristinato in Posta in arrivo',
        spam: 'Segnalato come Spam (Sentinel aggiornato)',
        archive: 'Spostato in Archivio',
        trash: 'Spostato nel Cestino'
      }
      notify(labels[targetFolder] || 'Messaggio spostato')
      selectedMail.value = null
      await fetchMessages(false)
    }
  } catch (err: any) {
    notify(err?.message || 'Errore spostamento messaggio', true)
  }
}

async function toggleStar(mail: MailMessage) {
  const next = !mail.is_starred
  mail.is_starred = next
  await $dkpAdmin('/api/admin/mail/actions', {
    method: 'POST',
    body: { action: 'toggleStar', id: mail.id, isStarred: next }
  }).catch(() => {})
  await fetchMessages(true)
}

async function emptyCurrentFolder() {
  if (activeFolder.value !== 'spam' && activeFolder.value !== 'trash') return
  if (!confirm(`Eliminare definitivamente tutti i messaggi in ${activeFolder.value.toUpperCase()}?`)) return
  const res: any = await $dkpAdmin('/api/admin/mail/actions', {
    method: 'POST',
    body: { action: 'emptyFolder', folder: activeFolder.value }
  })
  if (res?.success) {
    notify(`Cartella svuotata (${res.deleted} messaggi eliminati).`)
    selectedMail.value = null
    await fetchMessages(false)
  }
}

function openCompose(replyTo?: MailMessage) {
  if (replyTo) {
    composeForm.value = {
      from: 'alex@devkernelpulse.org',
      to: replyTo.sender,
      subject: replyTo.subject.startsWith('Re:') ? replyTo.subject : `Re: ${replyTo.subject}`,
      body: `\n\n--- Messaggio originale da ${replyTo.sender} ---\n${replyTo.body_text || ''}`,
      replyToId: replyTo.id
    }
  } else {
    composeForm.value = {
      from: 'alex@devkernelpulse.org',
      to: '',
      subject: '',
      body: '',
      replyToId: undefined
    }
  }
  showCompose.value = true
}

async function sendMail() {
  if (!composeForm.value.to.trim() || !composeForm.value.subject.trim() || !composeForm.value.body.trim()) {
    notify('Compila destinatario, oggetto e messaggio.', true)
    return
  }
  isSending.value = true
  try {
    const escapedHtml = composeForm.value.body
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\n/g, '<br/>')

    const res: any = await $dkpAdmin('/api/admin/mail/send', {
      method: 'POST',
      body: {
        from: composeForm.value.from,
        to: composeForm.value.to,
        subject: composeForm.value.subject,
        html: `<div style="font-family:sans-serif;line-height:1.5;">${escapedHtml}</div>`,
        replyToId: composeForm.value.replyToId
      }
    })

    if (res?.success) {
      notify('Email inviata tramite DKP Mail Relay!')
      showCompose.value = false
      await fetchMessages(false)
    } else {
      notify(res?.error || 'Email accodata per retry SMTP.', true)
    }
  } catch (err: any) {
    notify(err?.message || 'Errore invio email', true)
  } finally {
    isSending.value = false
  }
}

function sentinelBadgeClass(verdict: string) {
  if (verdict === 'QUARANTINE' || verdict === 'SPAM') {
    return 'bg-rose-500/15 border-rose-500/40 text-rose-300'
  }
  if (verdict === 'SUSPICIOUS') {
    return 'bg-amber-500/15 border-amber-500/40 text-amber-300'
  }
  if (verdict === 'VERIFIED_OUTBOUND') {
    return 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300'
  }
  return 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
}

function formatDate(iso: string) {
  if (!iso) return ''
  try {
    return new Date(iso).toLocaleString('it-IT', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    })
  } catch {
    return iso
  }
}

onMounted(() => fetchMessages(false))
</script>

<template>
  <DkpAdminShell
    title="DKP Mail Nexus © v2.8"
    subtitle="Webmail Pure SQL su Neon PostgreSQL protetta da Sentinel Mail Guard (Anti-Phishing & Prompt Injection)."
    badge="NEXUS MAIL ENGINE v2.8"
    seo-title="DKP Mail Nexus v2.8 — Webmail & Sentinel Guard"
  >
    <template #actions>
      <button
        type="button"
        @click="openCompose()"
        class="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold border-none cursor-pointer"
      >
        + Scrivi Email
      </button>
      <NuxtLink
        to="/admin/autoresponder"
        class="px-3.5 py-2.5 rounded-xl bg-dkp-bg border border-dkp-border text-cyan-300 font-bold no-underline"
      >
        Autoresponder
      </NuxtLink>
      <button
        type="button"
        @click="fetchMessages(true)"
        class="px-3.5 py-2.5 rounded-xl bg-dkp-bg border border-dkp-border text-slate-200 font-bold cursor-pointer"
      >
        Aggiorna
      </button>
    </template>

    <div v-if="feedbackMsg" class="bg-emerald-500/15 border border-emerald-400 text-emerald-300 font-mono text-xs font-bold px-4 py-3 rounded-xl">
      {{ feedbackMsg }}
    </div>
    <div v-if="errorMsg" class="bg-rose-500/15 border border-rose-400 text-rose-300 font-mono text-xs font-bold px-4 py-3 rounded-xl">
      {{ errorMsg }}
    </div>

    <!-- PANNELLO COMPOSIZIONE -->
    <form
      v-if="showCompose"
      @submit.prevent="sendMail"
      class="bg-dkp-card/95 border border-cyan-500/40 rounded-2xl p-5 card-glow space-y-3 font-mono text-xs"
    >
      <div class="flex items-center justify-between">
        <span class="font-bold text-cyan-300 uppercase">Nuovo Messaggio — {{ composeForm.from }}</span>
        <button type="button" @click="showCompose = false" class="text-slate-400 hover:text-white bg-transparent border-none cursor-pointer font-bold">
          Chiudi ✕
        </button>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
        <input
          v-model="composeForm.to"
          type="email"
          required
          placeholder="Destinatario (es. team@google.com)..."
          class="bg-[#030712] border border-slate-700 text-white px-4 py-2.5 rounded-xl outline-none focus:border-cyan-400 box-border"
        />
        <input
          v-model="composeForm.subject"
          type="text"
          required
          placeholder="Oggetto..."
          class="bg-[#030712] border border-slate-700 text-white px-4 py-2.5 rounded-xl outline-none focus:border-cyan-400 box-border"
        />
      </div>

      <textarea
        v-model="composeForm.body"
        rows="5"
        required
        placeholder="Scrivi il contenuto del messaggio..."
        class="w-full bg-[#030712] border border-slate-700 text-slate-100 p-4 rounded-xl outline-none focus:border-cyan-400 box-border font-sans text-sm"
      />

      <div class="flex justify-end gap-2">
        <button type="button" @click="showCompose = false" class="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 border-none font-bold cursor-pointer">
          Annulla
        </button>
        <button
          type="submit"
          :disabled="isSending"
          class="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold border-none cursor-pointer disabled:opacity-50"
        >
          {{ isSending ? 'Invio in corso...' : 'Invia Messaggio' }}
        </button>
      </div>
    </form>

    <!-- LAYOUT WEBMAIL: SIDEBAR CARTELLE + LISTA + LETTORE -->
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 font-mono text-xs">
      <!-- SIDEBAR CARTELLE -->
      <aside class="lg:col-span-3 bg-dkp-card/95 border border-dkp-border rounded-2xl p-3 card-glow space-y-1.5 h-fit">
        <div class="px-3 py-2 text-[10px] uppercase tracking-wider text-slate-400 font-bold">
          Cartelle Casella
        </div>

        <button
          v-for="f in folders"
          :key="f.key"
          type="button"
          @click="selectFolder(f.key)"
          :class="[
            'w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-left font-bold cursor-pointer transition',
            activeFolder === f.key
              ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300'
              : 'bg-transparent border-transparent text-slate-300 hover:bg-slate-900/70'
          ]"
        >
          <span>{{ f.label }}</span>
          <span
            v-if="f.badge > 0"
            :class="[
              'px-2 py-0.5 rounded-full text-[10px] font-extrabold',
              f.key === 'spam'
                ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                : f.highlight
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-slate-800 text-slate-300'
            ]"
          >
            {{ f.badge }}
          </span>
        </button>

        <div class="pt-3 mt-3 border-t border-dkp-border/70 px-3 py-2 space-y-1 text-[11px] text-slate-400">
          <div class="text-emerald-400 font-bold">● Sentinel Mail Guard v2.8</div>
          <div>Filtro attivo su phishing, homoglyph e prompt injection.</div>
        </div>
      </aside>

      <!-- AREA MESSAGGI E DETTAGLIO -->
      <section class="lg:col-span-9 bg-dkp-card/95 border border-dkp-border rounded-2xl overflow-hidden card-glow">
        <!-- BARRA RICERCA E AZIONI CARTELLA -->
        <div class="p-3.5 border-b border-dkp-border flex flex-wrap items-center gap-2 justify-between bg-[#030712]/70">
          <form @submit.prevent="fetchMessages(false)" class="flex items-center gap-2 flex-1 min-w-[220px]">
            <input
              v-model="searchQuery"
              type="text"
              placeholder="Cerca mittente, destinatario o oggetto..."
              class="w-full bg-[#030712] border border-slate-700 text-white px-3.5 py-2 rounded-xl outline-none focus:border-cyan-400 box-border"
            />
            <button type="submit" class="px-3.5 py-2 rounded-xl bg-slate-800 text-cyan-300 border-none font-bold cursor-pointer">
              Cerca
            </button>
          </form>

          <button
            v-if="(activeFolder === 'spam' || activeFolder === 'trash') && mails.length > 0"
            type="button"
            @click="emptyCurrentFolder"
            class="px-3 py-2 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 font-bold cursor-pointer"
          >
            Svuota {{ activeFolder === 'spam' ? 'Spam' : 'Cestino' }}
          </button>
        </div>

        <!-- DETTAGLIO SINGOLO MESSAGGIO -->
        <div v-if="selectedMail" class="p-5 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-dkp-border">
            <button
              type="button"
              @click="selectedMail = null"
              class="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-200 border-none font-bold cursor-pointer"
            >
              &larr; Torna alla lista
            </button>

            <div class="flex flex-wrap items-center gap-2">
              <button
                type="button"
                @click="openCompose(selectedMail)"
                class="px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 border-none font-extrabold cursor-pointer"
              >
                Rispondi
              </button>
              <button
                v-if="selectedMail.folder !== 'spam'"
                type="button"
                @click="moveMessage([selectedMail.id], 'spam')"
                class="px-3 py-1.5 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-300 font-bold cursor-pointer"
              >
                Segna come Spam
              </button>
              <button
                v-else
                type="button"
                @click="moveMessage([selectedMail.id], 'inbox')"
                class="px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 font-bold cursor-pointer"
              >
                Non è Spam (Sposta in Inbox)
              </button>
              <button
                v-if="selectedMail.folder !== 'archive'"
                type="button"
                @click="moveMessage([selectedMail.id], 'archive')"
                class="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-200 border-none font-bold cursor-pointer"
              >
                Archivia
              </button>
              <button
                v-if="selectedMail.folder !== 'trash'"
                type="button"
                @click="moveMessage([selectedMail.id], 'trash')"
                class="px-3 py-1.5 rounded-lg bg-slate-800 text-amber-300 border-none font-bold cursor-pointer"
              >
                Cestino
              </button>
            </div>
          </div>

          <div class="space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h2 class="text-lg font-sans font-bold text-white m-0">{{ selectedMail.subject }}</h2>
              <span :class="['px-2.5 py-1 rounded text-[10px] font-bold border', sentinelBadgeClass(selectedMail.sentinel_verdict)]">
                SENTINEL: {{ selectedMail.sentinel_verdict }} ({{ selectedMail.sentinel_score }}/100)
              </span>
            </div>

            <div class="text-slate-400 flex flex-wrap justify-between gap-2">
              <span>Da: <strong class="text-slate-200">{{ selectedMail.sender }}</strong> &rarr; A: <strong class="text-cyan-300">{{ selectedMail.recipient }}</strong></span>
              <span>{{ formatDate(selectedMail.created_at) }}</span>
            </div>

            <div
              v-if="selectedMail.sentinel_reasons?.length"
              class="flex flex-wrap gap-1.5 pt-1"
            >
              <span
                v-for="reason in selectedMail.sentinel_reasons"
                :key="reason"
                class="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-[10px] text-slate-300"
              >
                {{ reason }}
              </span>
            </div>
          </div>

          <div class="bg-[#030712] border border-slate-800 rounded-xl p-4 font-sans text-sm text-slate-200 leading-relaxed whitespace-pre-wrap break-words">
            {{ selectedMail.body_text || '(Nessun contenuto testuale)' }}
          </div>
        </div>

        <!-- LISTA MESSAGGI -->
        <div v-else-if="isLoading" class="p-10 text-center text-cyan-400">
          Caricamento messaggi da Neon PostgreSQL...
        </div>

        <div v-else-if="mails.length === 0" class="p-10 text-center text-slate-400">
          Nessun messaggio nella cartella <strong class="text-white uppercase">{{ activeFolder }}</strong>.
        </div>

        <div v-else class="divide-y divide-dkp-border/60">
          <div
            v-for="m in mails"
            :key="m.id"
            @click="openMessage(m)"
            :class="[
              'p-4 flex items-center justify-between gap-3 cursor-pointer transition hover:bg-slate-900/60',
              !m.is_read ? 'bg-cyan-950/15' : ''
            ]"
          >
            <div class="flex items-center gap-3 min-w-0 flex-1">
              <button
                type="button"
                @click.stop="toggleStar(m)"
                class="bg-transparent border-none text-base cursor-pointer p-0"
                :class="m.is_starred ? 'text-amber-400' : 'text-slate-600 hover:text-slate-300'"
              >
                ★
              </button>

              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-2">
                  <span :class="['truncate', !m.is_read ? 'font-extrabold text-white' : 'text-slate-300']">
                    {{ m.direction === 'OUTBOUND' ? `A: ${m.recipient}` : m.sender }}
                  </span>
                  <span :class="['px-2 py-0.5 rounded text-[9px] font-bold border shrink-0', sentinelBadgeClass(m.sentinel_verdict)]">
                    {{ m.sentinel_verdict }}
                  </span>
                </div>
                <div :class="['font-sans text-sm truncate mt-0.5', !m.is_read ? 'font-bold text-cyan-200' : 'text-slate-200']">
                  {{ m.subject }}
                </div>
                <div class="font-sans text-xs text-slate-400 truncate mt-0.5">
                  {{ m.body_text }}
                </div>
              </div>
            </div>

            <div class="flex items-center gap-2 shrink-0">
              <span class="text-[11px] text-slate-400">{{ formatDate(m.created_at) }}</span>
              <button
                v-if="m.folder !== 'spam'"
                type="button"
                title="Segna come Spam"
                @click.stop="moveMessage([m.id], 'spam')"
                class="px-2 py-1 rounded bg-rose-500/10 border border-rose-500/30 text-rose-300 text-[10px] font-bold cursor-pointer"
              >
                Spam
              </button>
              <button
                v-else
                type="button"
                title="Sposta in Posta in arrivo"
                @click.stop="moveMessage([m.id], 'inbox')"
                class="px-2 py-1 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-[10px] font-bold cursor-pointer"
              >
                Inbox
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  </DkpAdminShell>
</template>
