<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import DkpAdminShell from '~/components/admin/DkpAdminShell.vue'
import DkpRoleBadge from '~/components/DkpRoleBadge.vue'
import { DKP_ROLES_META } from '~/utils/rbac'

definePageMeta({
  middleware: 'admin-only'
})

interface UserRow {
  id: number
  username: string
  email: string
  role: string
  karma: number
  isBanned: boolean
  createdAt?: string
}

const AVAILABLE_ROLES = [
  { value: 'SUPERADMIN', label: 'SUPERADMIN (Root Completo)' },
  { value: 'ADMIN', label: 'ADMIN (Amministratore)' },
  { value: 'REDAZIONE', label: 'REDAZIONE (Blog & Newsletter)' },
  { value: 'MODERATORE', label: 'MODERATORE (Nodi & Sentinel)' },
  { value: 'CURATOR', label: 'CURATOR (Jobs, Bounties & Feed)' },
  { value: 'AUDITOR', label: 'AUDITOR (Security, Vault & API)' },
  { value: 'BUILDER', label: 'BUILDER (Verified Dev)' },
  { value: 'USER', label: 'USER (Standard)' }
]

const users = ref<UserRow[]>([])
const isLoading = ref(true)
const searchQuery = ref('')
const roleFilter = ref('ALL')
const feedbackMsg = ref('')
const errorMsg = ref('')

async function fetchUsers() {
  isLoading.value = true
  try {
    const res: any = await $dkpAdmin(`/api/admin/users?_t=${Date.now()}`)
    if (res?.success) users.value = res.data || []
  } finally {
    isLoading.value = false
  }
}

const filteredUsers = computed(() => {
  const q = searchQuery.value.toLowerCase().trim()
  return users.value.filter((u) => {
    const normRole = String(u.role || 'USER').toUpperCase()
    if (roleFilter.value !== 'ALL' && normRole !== roleFilter.value) return false
    if (!q) return true
    return (
      (u.username || '').toLowerCase().includes(q) ||
      (u.email || '').toLowerCase().includes(q) ||
      normRole.toLowerCase().includes(q)
    )
  })
})

async function changeRole(u: UserRow, role: string) {
  feedbackMsg.value = ''
  errorMsg.value = ''
  try {
    const res: any = await $dkpAdmin('/api/admin/users', {
      method: 'POST',
      body: { action: 'set_role', id: u.id, role }
    })
    if (res?.success) {
      u.role = role
      feedbackMsg.value = res.message
    }
  } catch (err: any) {
    errorMsg.value = err?.data?.statusMessage || 'Errore aggiornamento ruolo RBAC.'
  }
}

async function toggleBan(u: UserRow) {
  feedbackMsg.value = ''
  errorMsg.value = ''
  try {
    const res: any = await $dkpAdmin('/api/admin/users', {
      method: 'POST',
      body: { action: 'toggle_ban', id: u.id }
    })
    if (res?.success) {
      u.isBanned = !u.isBanned
      feedbackMsg.value = res.message
    }
  } catch (err: any) {
    errorMsg.value = err?.data?.statusMessage || 'Errore moderazione account.'
  }
}

onMounted(fetchUsers)
</script>

<template>
  <DkpAdminShell
    title="Utenti & RBAC Access Control"
    subtitle="Gestisci i ruoli operativi (SUPERADMIN, REDAZIONE, MODERATORE, CURATOR, AUDITOR, BUILDER, USER) e la sicurezza account."
    badge="IAM & RBAC v2.7"
    seo-title="Utenti & RBAC — DKP Admin v2.7"
  >
    <template #actions>
      <button type="button" @click="fetchUsers" class="px-4 py-2.5 rounded-xl bg-dkp-bg border border-dkp-border text-cyan-400 font-bold cursor-pointer">
        Aggiorna Lista
      </button>
    </template>

    <!-- LEGENDA RUOLI OPERATIVI -->
    <section class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 font-mono text-xs">
      <div
        v-for="rKey in ['SUPERADMIN', 'REDAZIONE', 'MODERATORE', 'CURATOR', 'AUDITOR']"
        :key="rKey"
        class="bg-dkp-card/90 border border-dkp-border rounded-2xl p-3.5 flex flex-col gap-1.5"
      >
        <div class="flex items-center justify-between">
          <DkpRoleBadge :role="rKey" />
          <NuxtLink :to="DKP_ROLES_META[rKey]?.homeRoute" class="text-[10px] text-cyan-400 hover:underline no-underline">
            Apri Area &rarr;
          </NuxtLink>
        </div>
        <p class="text-[11px] text-slate-400 m-0 leading-snug font-sans">
          {{ DKP_ROLES_META[rKey]?.description }}
        </p>
      </div>
    </section>

    <div v-if="feedbackMsg" class="bg-emerald-500/15 border border-emerald-400 text-emerald-300 font-mono text-xs font-bold px-4 py-3 rounded-xl">
      {{ feedbackMsg }}
    </div>
    <div v-if="errorMsg" class="bg-rose-500/15 border border-rose-400 text-rose-300 font-mono text-xs font-bold px-4 py-3 rounded-xl">
      {{ errorMsg }}
    </div>

    <section class="bg-dkp-card/95 border border-dkp-border rounded-2xl p-4 card-glow flex flex-col sm:flex-row gap-3">
      <input
        v-model="searchQuery"
        type="text"
        placeholder="Filtra utenti per username, email o ruolo..."
        class="flex-1 bg-dkp-bg border border-dkp-border text-white px-4 py-2.5 rounded-xl text-xs font-mono outline-none focus:border-cyan-400 box-border"
      />
      <select
        v-model="roleFilter"
        class="bg-dkp-bg border border-dkp-border text-cyan-300 font-mono font-bold px-4 py-2.5 rounded-xl text-xs cursor-pointer"
      >
        <option value="ALL">Tutti i Ruoli ({{ users.length }})</option>
        <option v-for="r in AVAILABLE_ROLES" :key="r.value" :value="r.value">{{ r.value }}</option>
      </select>
    </section>

    <section class="bg-dkp-card/95 border border-dkp-border rounded-2xl overflow-hidden card-glow font-mono text-xs">
      <div v-if="isLoading" class="p-8 text-center text-cyan-400">Caricamento utenti da Neon DB...</div>
      <div v-else class="overflow-x-auto">
        <table class="w-full text-left border-collapse">
          <thead>
            <tr class="bg-dkp-bg border-b border-dkp-border text-slate-400 uppercase text-[11px]">
              <th class="p-4">Utente</th>
              <th class="p-4">Badge Attivo</th>
              <th class="p-4">Email</th>
              <th class="p-4">Karma</th>
              <th class="p-4">Assegna Ruolo RBAC</th>
              <th class="p-4 text-right">Moderazione</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-dkp-border/60">
            <tr v-for="u in filteredUsers" :key="u.id" class="hover:bg-slate-900/50">
              <td class="p-4 font-bold text-white">@{{ u.username }}</td>
              <td class="p-4">
                <DkpRoleBadge :role="u.role" :username="u.username" />
              </td>
              <td class="p-4 text-slate-300">{{ u.email }}</td>
              <td class="p-4 text-emerald-400 font-bold">{{ u.karma }}</td>
              <td class="p-4">
                <select
                  :value="(u.role || 'USER').toUpperCase()"
                  @change="changeRole(u, ($event.target as HTMLSelectElement).value)"
                  class="bg-dkp-bg border border-dkp-border text-cyan-300 font-bold px-2.5 py-1.5 rounded-lg cursor-pointer"
                >
                  <option v-for="r in AVAILABLE_ROLES" :key="r.value" :value="r.value">
                    {{ r.label }}
                  </option>
                </select>
              </td>
              <td class="p-4 text-right">
                <button
                  type="button"
                  @click="toggleBan(u)"
                  :class="[
                    'px-3 py-1.5 rounded-lg border font-bold cursor-pointer',
                    u.isBanned ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300' : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                  ]"
                >
                  {{ u.isBanned ? 'Riabilita' : 'Sospendi' }}
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </DkpAdminShell>
</template>
