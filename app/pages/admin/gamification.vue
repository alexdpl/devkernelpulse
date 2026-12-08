<!-- app/pages/admin/gamification.vue -->
<script setup lang="ts">
import { ref, onMounted } from 'vue'
import DkpAdminShell from '~/components/admin/DkpAdminShell.vue'

definePageMeta({
  middleware: 'admin-only'
})

const isLoading = ref(true)
const isSubmitting = ref(false)
const toastMsg = ref('')
const toastIsError = ref(false)

const users = ref<any[]>([])
const badges = ref<any[]>([])
const quests = ref<any[]>([])
const recentTransactions = ref<any[]>([])
const foundingAssignedCount = ref(0)

const xpForm = ref({
  userId: 1,
  points: 150,
  reason: ''
})

const badgeForm = ref({
  name: '',
  description: '',
  iconSvg: '🛡️',
  colorTone: 'emerald' as 'emerald' | 'cyan' | 'violet' | 'amber',
  triggerRule: 'MANUAL'
})

const assignBadgeForm = ref({
  userId: 1,
  badgeId: 1
})

const questForm = ref({
  title: '',
  description: '',
  xpReward: 50,
  badgeSlug: '',
  questType: 'standard' as 'standard' | 'secret' | 'daily',
  secretCode: '',
  actionUrl: '/nodes'
})

function notify(msg: string, isError = false) {
  toastMsg.value = msg
  toastIsError.value = isError
  setTimeout(() => {
    toastMsg.value = ''
  }, 4500)
}

function badgeToneClasses(tone: string) {
  switch (String(tone || '').toLowerCase()) {
    case 'amber':
      return 'bg-amber-500/15 border-amber-400/60 text-amber-200'
    case 'violet':
      return 'bg-violet-500/15 border-violet-400/60 text-violet-200'
    case 'cyan':
      return 'bg-cyan-500/15 border-cyan-400/60 text-cyan-200'
    default:
      return 'bg-emerald-500/15 border-emerald-400/60 text-emerald-200'
  }
}

async function loadAdminGamification() {
  isLoading.value = true
  try {
    const res: any = await $dkpAdmin(`/api/admin/gamification?_t=${Date.now()}`)
    if (res?.success) {
      users.value = res.users || []
      badges.value = res.badges || []
      quests.value = res.quests || []
      recentTransactions.value = res.recentTransactions || []
      foundingAssignedCount.value = Number(res.foundingAssignedCount || 0)

      if (users.value.length > 0 && !users.value.some((u) => u.id === xpForm.value.userId)) {
        xpForm.value.userId = users.value[0].id
        assignBadgeForm.value.userId = users.value[0].id
      }
      if (badges.value.length > 0 && !badges.value.some((b) => b.id === assignBadgeForm.value.badgeId)) {
        assignBadgeForm.value.badgeId = badges.value[0].id
      }
    }
  } catch (err: any) {
    notify(err?.data?.statusMessage || 'Errore caricamento dati Gamification.', true)
  } finally {
    isLoading.value = false
  }
}

async function handleAdjustXp() {
  if (!xpForm.value.reason.trim()) {
    return notify('Inserisci il motivo o il riferimento di tracking.', true)
  }
  isSubmitting.value = true
  try {
    const res: any = await $dkpAdmin('/api/admin/gamification', {
      method: 'POST',
      body: {
        action: 'adjust_xp',
        userId: xpForm.value.userId,
        points: xpForm.value.points,
        reason: xpForm.value.reason.trim()
      }
    })
    notify(res.message || 'Variazione XP applicata.')
    xpForm.value.reason = ''
    await loadAdminGamification()
  } catch (err: any) {
    notify(err?.data?.statusMessage || 'Errore durante la variazione XP.', true)
  } finally {
    isSubmitting.value = false
  }
}

async function handleCreateBadge() {
  if (!badgeForm.value.name.trim() || !badgeForm.value.description.trim()) {
    return notify('Compila nome e descrizione del badge.', true)
  }
  isSubmitting.value = true
  try {
    const res: any = await $dkpAdmin('/api/admin/gamification', {
      method: 'POST',
      body: {
        action: 'create_badge',
        ...badgeForm.value
      }
    })
    notify(res.message || 'Badge creato con successo.')
    badgeForm.value.name = ''
    badgeForm.value.description = ''
    await loadAdminGamification()
  } catch (err: any) {
    notify(err?.data?.statusMessage || 'Errore creazione badge.', true)
  } finally {
    isSubmitting.value = false
  }
}

async function handleAssignBadge() {
  isSubmitting.value = true
  try {
    const res: any = await $dkpAdmin('/api/admin/gamification', {
      method: 'POST',
      body: {
        action: 'assign_badge',
        ...assignBadgeForm.value
      }
    })
    notify(res.message || 'Badge assegnato con successo.')
    await loadAdminGamification()
  } catch (err: any) {
    notify(err?.data?.statusMessage || 'Errore assegnazione badge.', true)
  } finally {
    isSubmitting.value = false
  }
}

async function handleSeedFounding() {
  isSubmitting.value = true
  try {
    const res: any = await $dkpAdmin('/api/admin/gamification', {
      method: 'POST',
      body: { action: 'seed_founding' }
    })
    notify(res.message || 'Founding Members #001-#100 elaborati.')
    await loadAdminGamification()
  } catch (err: any) {
    notify(err?.data?.statusMessage || 'Errore generazione Founding Members.', true)
  } finally {
    isSubmitting.value = false
  }
}

async function handleCreateQuest() {
  if (!questForm.value.title.trim() || !questForm.value.description.trim()) {
    return notify('Titolo e descrizione della Quest sono obbligatori.', true)
  }
  isSubmitting.value = true
  try {
    const res: any = await $dkpAdmin('/api/admin/gamification', {
      method: 'POST',
      body: {
        action: 'create_quest',
        ...questForm.value
      }
    })
    notify(res.message || 'Quest pubblicata con successo.')
    questForm.value.title = ''
    questForm.value.description = ''
    questForm.value.secretCode = ''
    questForm.value.badgeSlug = ''
    await loadAdminGamification()
  } catch (err: any) {
    notify(err?.data?.statusMessage || 'Errore creazione Quest.', true)
  } finally {
    isSubmitting.value = false
  }
}

async function handleToggleQuest(questId: number) {
  try {
    await $dkpAdmin('/api/admin/gamification', {
      method: 'POST',
      body: { action: 'toggle_quest', questId }
    })
    await loadAdminGamification()
  } catch (err: any) {
    notify(err?.data?.statusMessage || 'Errore cambio stato Quest.', true)
  }
}

async function handleRunStreakCron() {
  isSubmitting.value = true
  try {
    const res: any = await $dkpAdmin('/api/admin/gamification', {
      method: 'POST',
      body: { action: 'run_streak_cron' }
    })
    notify(res.message || 'Streak Cron eseguito.')
  } catch (err: any) {
    notify(err?.data?.statusMessage || 'Errore esecuzione Streak Cron.', true)
  } finally {
    isSubmitting.value = false
  }
}

onMounted(loadAdminGamification)
</script>

<template>
  <DkpAdminShell
    title="Admin Gamification XP, Badges & Quests"
    subtitle="Gestione centrale dell'economia XP Pure SQL, creazione Badge nei 4 colori DKP, 100 Founding Members (#001-#100), Streak Cron e Quest."
    badge="XP ECONOMY • PURE SQL"
    seo-title="Admin Gamification — DevKernelPulse"
  >
    <template #actions>
      <button
        type="button"
        :disabled="isSubmitting"
        @click="handleSeedFounding"
        class="px-4 py-2.5 rounded-xl bg-amber-500/20 border border-amber-400/60 text-amber-200 hover:bg-amber-500/30 font-bold cursor-pointer transition-colors disabled:opacity-50"
      >
        👑 Founding Members #001-#100 ({{ foundingAssignedCount }}/100)
      </button>
      <button
        type="button"
        :disabled="isSubmitting"
        @click="handleRunStreakCron"
        class="px-4 py-2.5 rounded-xl bg-cyan-500/20 border border-cyan-400/60 text-cyan-200 hover:bg-cyan-500/30 font-bold cursor-pointer transition-colors disabled:opacity-50"
      >
        🔥 Esegui Streak Cron
      </button>
    </template>

    <!-- TOAST FEEDBACK -->
    <div
      v-if="toastMsg"
      class="px-4 py-3 rounded-xl font-mono text-xs font-bold border"
      :class="toastIsError ? 'bg-rose-500/20 border-rose-400 text-rose-200' : 'bg-emerald-500/20 border-emerald-400 text-emerald-200'"
    >
      {{ toastMsg }}
    </div>

    <!-- KPI RAPIDI GAMIFICATION -->
    <section class="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
      <div class="bg-dkp-card/95 border border-emerald-500/35 rounded-2xl p-4">
        <div class="text-[10px] text-emerald-400 font-bold uppercase">UTENTI IN ECONOMIA XP</div>
        <div class="text-2xl font-extrabold text-white mt-1">{{ users.length }}</div>
      </div>
      <div class="bg-dkp-card/95 border border-violet-500/35 rounded-2xl p-4">
        <div class="text-[10px] text-violet-400 font-bold uppercase">BADGE ATTIVI</div>
        <div class="text-2xl font-extrabold text-violet-300 mt-1">{{ badges.length }}</div>
      </div>
      <div class="bg-dkp-card/95 border border-amber-500/35 rounded-2xl p-4">
        <div class="text-[10px] text-amber-400 font-bold uppercase">FOUNDING MEMBERS</div>
        <div class="text-2xl font-extrabold text-amber-300 mt-1">{{ foundingAssignedCount }} / 100</div>
      </div>
      <div class="bg-dkp-card/95 border border-cyan-500/35 rounded-2xl p-4">
        <div class="text-[10px] text-cyan-400 font-bold uppercase">QUEST PUBBLICATE</div>
        <div class="text-2xl font-extrabold text-cyan-300 mt-1">{{ quests.length }}</div>
      </div>
    </section>

    <!-- GRIGLIA PRINCIPALE: XP MANUALE + STUDIO BADGE -->
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6 font-mono">
      <!-- 1. ASSEGNAZIONE / RIMOZIONE XP MANUALE -->
      <section class="bg-dkp-card/95 border border-emerald-500/35 rounded-2xl p-6 space-y-4">
        <div class="flex items-center justify-between">
          <h2 class="text-base font-extrabold text-emerald-300 m-0">⚡ Assegnazione / Rimozione XP Manuale</h2>
          <span class="text-[10px] text-slate-400">Ledger Pure SQL</span>
        </div>

        <form @submit.prevent="handleAdjustXp" class="space-y-3 text-xs">
          <div>
            <label class="block text-slate-400 mb-1">Seleziona Utente</label>
            <select v-model="xpForm.userId" class="w-full bg-[#030712] border border-slate-800 text-white p-2.5 rounded-xl outline-none focus:border-emerald-400">
              <option v-for="u in users" :key="u.id" :value="u.id">
                #{{ u.id }} @{{ u.username }} — {{ Number(u.xp || 0).toLocaleString('it-IT') }} XP
              </option>
            </select>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-slate-400 mb-1">Punti XP (+ o -)</label>
              <input
                v-model.number="xpForm.points"
                type="number"
                required
                class="w-full bg-[#030712] border border-slate-800 text-white p-2.5 rounded-xl outline-none focus:border-emerald-400"
              />
            </div>
            <div class="flex items-end gap-1.5">
              <button type="button" @click="xpForm.points = 50" class="flex-1 py-2.5 rounded-xl bg-[#030712] border border-slate-800 text-cyan-300 text-[11px] font-bold cursor-pointer">+50</button>
              <button type="button" @click="xpForm.points = 150" class="flex-1 py-2.5 rounded-xl bg-[#030712] border border-slate-800 text-emerald-300 text-[11px] font-bold cursor-pointer">+150</button>
              <button type="button" @click="xpForm.points = -50" class="flex-1 py-2.5 rounded-xl bg-[#030712] border border-slate-800 text-rose-300 text-[11px] font-bold cursor-pointer">-50</button>
            </div>
          </div>

          <div>
            <label class="block text-slate-400 mb-1">Motivo / Tracking *</label>
            <input
              v-model="xpForm.reason"
              type="text"
              required
              placeholder="Es. Bug Report verificato #42 oppure Correzione saldo"
              class="w-full bg-[#030712] border border-slate-800 text-white p-2.5 rounded-xl outline-none focus:border-emerald-400"
            />
          </div>

          <button
            type="submit"
            :disabled="isSubmitting"
            class="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold cursor-pointer border-none transition-colors disabled:opacity-50"
          >
            Applica Variazione XP
          </button>
        </form>

        <!-- ULTIME TRANSAZIONI -->
        <div class="pt-3 border-t border-slate-800 space-y-2">
          <div class="text-[11px] text-slate-400 font-bold uppercase">Ultime Transazioni XP</div>
          <div class="space-y-1.5 max-h-52 overflow-y-auto text-[11px]">
            <div v-if="recentTransactions.length === 0" class="text-slate-500">Nessuna transazione registrata.</div>
            <div
              v-for="tx in recentTransactions.slice(0, 10)"
              :key="tx.id"
              class="flex items-center justify-between gap-2 bg-[#030712] px-3 py-2 rounded-lg border border-slate-800"
            >
              <span class="truncate text-slate-300">@{{ tx.username || tx.user_id }}: {{ tx.action }}</span>
              <span
                class="shrink-0 font-extrabold"
                :class="Number(tx.points) >= 0 ? 'text-emerald-400' : 'text-rose-400'"
              >
                {{ Number(tx.points) >= 0 ? `+${tx.points}` : tx.points }} XP
              </span>
            </div>
          </div>
        </div>
      </section>

      <!-- 2. CREAZIONE & ASSEGNAZIONE BADGE (4 COLORI DKP) -->
      <section class="bg-dkp-card/95 border border-violet-500/35 rounded-2xl p-6 space-y-4">
        <div class="flex items-center justify-between">
          <h2 class="text-base font-extrabold text-violet-300 m-0">🛡️ Creazione &amp; Assegnazione Badge</h2>
          <span class="text-[10px] text-slate-400">4 Colori DKP</span>
        </div>

        <form @submit.prevent="handleCreateBadge" class="space-y-3 text-xs">
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              v-model="badgeForm.name"
              type="text"
              required
              placeholder="Nome Badge (es. Kernel Pioneer)"
              class="sm:col-span-2 bg-[#030712] border border-slate-800 text-white p-2.5 rounded-xl outline-none focus:border-violet-400"
            />
            <input
              v-model="badgeForm.iconSvg"
              type="text"
              placeholder="Icona (Emoji/SVG)"
              class="bg-[#030712] border border-slate-800 text-white p-2.5 rounded-xl outline-none focus:border-violet-400"
            />
          </div>

          <input
            v-model="badgeForm.description"
            type="text"
            required
            placeholder="Descrizione del riconoscimento..."
            class="w-full bg-[#030712] border border-slate-800 text-white p-2.5 rounded-xl outline-none focus:border-violet-400"
          />

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-slate-400 mb-1">Colore Specifico DKP</label>
              <select v-model="badgeForm.colorTone" class="w-full bg-[#030712] border border-slate-800 text-white p-2.5 rounded-xl outline-none">
                <option value="emerald">🟢 Verde Neon (Emerald)</option>
                <option value="cyan">🔵 Cyan (Sky/Cyan)</option>
                <option value="violet">🟣 Violet (AI/Security)</option>
                <option value="amber">🟡 Oro (Founding/VIP)</option>
              </select>
            </div>
            <div>
              <label class="block text-slate-400 mb-1">Trigger Automatico</label>
              <select v-model="badgeForm.triggerRule" class="w-full bg-[#030712] border border-slate-800 text-white p-2.5 rounded-xl outline-none">
                <option value="MANUAL">Assegnazione Manuale</option>
                <option value="FIRST_POST">Primo Post / Thread</option>
                <option value="STREAK_30">Streak 30 Giorni</option>
                <option value="STREAK_100">Streak 100 Giorni</option>
                <option value="BUG_REPORT">Bug Report Verificato</option>
              </select>
            </div>
          </div>

          <button
            type="submit"
            :disabled="isSubmitting"
            class="w-full py-2.5 rounded-xl bg-violet-500 hover:bg-violet-400 text-white font-extrabold cursor-pointer border-none transition-colors disabled:opacity-50"
          >
            Crea Nuovo Badge
          </button>
        </form>

        <!-- ASSEGNAZIONE MANUALE BADGE -->
        <form @submit.prevent="handleAssignBadge" class="pt-3 border-t border-slate-800 space-y-2.5 text-xs">
          <div class="text-[11px] text-amber-300 font-bold uppercase">Assegna Badge a Utente</div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <select v-model="assignBadgeForm.userId" class="bg-[#030712] border border-slate-800 text-white p-2.5 rounded-xl outline-none">
              <option v-for="u in users" :key="u.id" :value="u.id">@{{ u.username }}</option>
            </select>
            <select v-model="assignBadgeForm.badgeId" class="bg-[#030712] border border-slate-800 text-white p-2.5 rounded-xl outline-none">
              <option v-for="b in badges" :key="b.id" :value="b.id">{{ b.icon_svg }} {{ b.name }}</option>
            </select>
          </div>
          <button
            type="submit"
            :disabled="isSubmitting"
            class="w-full py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold cursor-pointer border-none transition-colors disabled:opacity-50"
          >
            Assegna Badge all'Utente
          </button>
        </form>
      </section>
    </div>

    <!-- CATALOGO BADGE ATTIVI -->
    <section class="bg-dkp-card/95 border border-slate-800 rounded-2xl p-6 space-y-4 font-mono">
      <div class="flex items-center justify-between">
        <h2 class="text-base font-extrabold text-white m-0">🏅 Catalogo Badge Registrati ({{ badges.length }})</h2>
        <span class="text-xs text-slate-400">+ 100 Founding Member (#001–#100)</span>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div
          v-for="b in badges"
          :key="b.id"
          :class="['rounded-xl p-3.5 border flex flex-col justify-between gap-2', badgeToneClasses(b.color_tone)]"
        >
          <div class="flex items-center justify-between">
            <span class="text-xl">{{ b.icon_svg }}</span>
            <span class="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded bg-black/30">
              {{ b.assigned_count || 0 }} assegnati
            </span>
          </div>
          <div>
            <div class="font-extrabold text-white">{{ b.name }}</div>
            <p class="text-[11px] text-slate-300 font-sans m-0 mt-1">{{ b.description }}</p>
          </div>
          <div class="text-[10px] opacity-80">Trigger: {{ b.trigger_rule }}</div>
        </div>
      </div>
    </section>

    <!-- 3. QUEST MANAGER (PUBBLICHE & SEGRETE) -->
    <section class="bg-dkp-card/95 border border-cyan-500/35 rounded-2xl p-6 space-y-4 font-mono">
      <div class="flex items-center justify-between">
        <h2 class="text-base font-extrabold text-cyan-300 m-0">🎯 Quest Manager (Pubbliche &amp; Secret Quests)</h2>
        <NuxtLink to="/quests" class="text-xs text-emerald-300 hover:underline no-underline font-bold">
          Apri pagina pubblica /quests &rarr;
        </NuxtLink>
      </div>

      <form @submit.prevent="handleCreateQuest" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs">
        <input
          v-model="questForm.title"
          type="text"
          required
          placeholder="Titolo Quest (es. Trova l'easter egg nel footer)"
          class="lg:col-span-2 bg-[#030712] border border-slate-800 text-white p-2.5 rounded-xl outline-none focus:border-cyan-400"
        />
        <input
          v-model="questForm.description"
          type="text"
          required
          placeholder="Descrizione obiettivo..."
          class="lg:col-span-2 bg-[#030712] border border-slate-800 text-white p-2.5 rounded-xl outline-none focus:border-cyan-400"
        />
        <select v-model="questForm.questType" class="bg-[#030712] border border-slate-800 text-white p-2.5 rounded-xl outline-none">
          <option value="standard">STANDARD QUEST</option>
          <option value="secret">SECRET QUEST</option>
          <option value="daily">DAILY QUEST</option>
        </select>
        <input
          v-model.number="questForm.xpReward"
          type="number"
          min="10"
          placeholder="XP (50/100)"
          class="bg-[#030712] border border-slate-800 text-white p-2.5 rounded-xl outline-none focus:border-cyan-400"
        />
        <input
          v-model="questForm.secretCode"
          type="text"
          placeholder="Stringa segreta (se Secret Quest)"
          class="lg:col-span-2 bg-[#030712] border border-slate-800 text-white p-2.5 rounded-xl outline-none focus:border-cyan-400"
        />
        <input
          v-model="questForm.badgeSlug"
          type="text"
          placeholder="Slug badge premio (es. explorer)"
          class="lg:col-span-2 bg-[#030712] border border-slate-800 text-white p-2.5 rounded-xl outline-none focus:border-cyan-400"
        />
        <button
          type="submit"
          :disabled="isSubmitting"
          class="lg:col-span-2 py-2.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-extrabold cursor-pointer border-none transition-colors disabled:opacity-50"
        >
          + Pubblica Nuova Quest
        </button>
      </form>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        <div
          v-for="q in quests"
          :key="q.id"
          class="bg-[#030712] border border-slate-800 rounded-xl p-4 flex items-center justify-between gap-3"
        >
          <div class="space-y-1">
            <div class="flex items-center gap-2 flex-wrap">
              <span class="px-2 py-0.5 rounded bg-violet-500/15 text-violet-300 border border-violet-500/35 text-[9px] font-black uppercase">
                {{ q.quest_type }}
              </span>
              <span class="font-bold text-white">{{ q.title }}</span>
            </div>
            <div class="text-[11px] text-slate-400">
              Premio: <strong class="text-emerald-400">+{{ q.xp_reward }} XP</strong>
              <span v-if="q.badge_slug"> + Badge <strong class="text-cyan-300">{{ q.badge_slug }}</strong></span>
              &bull; Completamenti: {{ q.completed_count || 0 }}
            </div>
          </div>

          <button
            type="button"
            @click="handleToggleQuest(q.id)"
            class="px-3 py-1.5 rounded-lg text-[10px] font-bold cursor-pointer border shrink-0"
            :class="q.is_active ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40' : 'bg-slate-800 text-slate-400 border-slate-700'"
          >
            {{ q.is_active ? 'ATTIVA' : 'IN PAUSA' }}
          </button>
        </div>
      </div>
    </section>
  </DkpAdminShell>
</template>