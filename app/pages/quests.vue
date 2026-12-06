<!-- app/pages/quests.vue -->
<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import DkpAdsWidget from '~/components/ads/DkpAdsWidget.vue'

useDkpSeo({
  title: 'DKP Quests & Secret Challenges — Guadagna XP & Badge',
  description: 'Completa le Quest tecniche e decifra la Secret Quest del Footer per sbloccare +50 XP e il Badge Explorer.',
  type: 'website',
  canonicalPath: '/quests'
})

const quests = ref<any[]>([])
const authenticated = ref(false)
const secretCodeInput = ref('')
const feedbackMsg = ref('')
const feedbackOk = ref(true)
const isLoading = ref(true)
const isRedeeming = ref(false)

const completedCount = computed(() => quests.value.filter((q) => q.completed).length)

async function loadQuests() {
  isLoading.value = true
  try {
    const res: any = await $fetch(`/api/quests?_t=${Date.now()}`)
    if (res?.success) {
      quests.value = res.quests || []
      authenticated.value = Boolean(res.authenticated)
    }
  } finally {
    isLoading.value = false
  }
}

async function redeemQuest(questId?: number) {
  feedbackMsg.value = ''
  isRedeeming.value = true
  try {
    const res: any = await $fetch('/api/quests/complete', {
      method: 'POST',
      body: {
        questId,
        secretCode: secretCodeInput.value.trim()
      }
    })
    if (res?.success) {
      feedbackOk.value = true
      feedbackMsg.value = `🎉 ${res.message}`
      secretCodeInput.value = ''
      if (import.meta.client) window.dispatchEvent(new Event('dkp:xp_updated'))
      await loadQuests()
    }
  } catch (err: any) {
    feedbackOk.value = false
    feedbackMsg.value = `⚠️ ${err?.data?.statusMessage || 'Errore durante il riscatto della Quest.'}`
  } finally {
    isRedeeming.value = false
  }
}

onMounted(loadQuests)
</script>

<template>
  <DkpLayout
    title="DKP Quests & Sfide"
    subtitle="Completa obiettivi tecnici e decifra gli Easter Egg del kernel per sbloccare XP e Badge"
    :show-sidebar-ads="false"
  >
    <div class="max-w-6xl mx-auto py-8 pb-24 px-4 sm:px-6 flex flex-col gap-8 font-mono">
      <!-- HERO + SECRET QUEST DECODER -->
      <section class="bg-gradient-to-br from-[#080e1e] via-[#050914] to-[#130c26] border border-violet-500/40 rounded-3xl p-6 sm:p-10 shadow-2xl space-y-5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="px-3 py-1 rounded-full bg-violet-500/15 border border-violet-500/40 text-violet-300 text-xs font-extrabold">
              🎯 DKP QUEST SYSTEM v2.6
            </span>
            <span class="px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-bold">
              Completate: {{ completedCount }} / {{ quests.length }}
            </span>
          </div>

          <div class="flex items-center gap-3">
            <NuxtLink to="/user/dashboard?tab=gamification" class="text-xs text-amber-300 hover:text-amber-200 no-underline font-bold">
              ⚡ Wallet XP
            </NuxtLink>
            <NuxtLink to="/docs/gamification" class="text-xs text-cyan-300 hover:text-emerald-300 no-underline font-bold">
              Guida &amp; Regole &rarr;
            </NuxtLink>
          </div>
        </div>

        <h1 class="text-2xl sm:text-4xl font-black text-white font-sans m-0">
          Quest Tecniche &amp; <span class="text-emerald-400">Secret Quests</span>
        </h1>

        <p class="text-xs sm:text-sm text-slate-300 font-sans m-0 leading-relaxed max-w-3xl">
          Completa le missioni attive della community oppure trova la stringa segreta nascosta nel Footer per ottenere <strong class="text-emerald-300">+50 XP</strong> e il Badge <strong class="text-cyan-300">Explorer</strong>.
        </p>

        <form @submit.prevent="redeemQuest()" class="bg-[#030712] border border-cyan-500/35 rounded-2xl p-4 flex flex-col sm:flex-row gap-3">
          <input
            v-model="secretCodeInput"
            type="text"
            placeholder="🔐 Incolla qui la stringa segreta trovata nel Footer (es. DKP-VAULT-2026-GENESIS)"
            class="flex-1 bg-[#080e1e] border border-slate-800 focus:border-cyan-400 text-emerald-300 px-4 py-3 rounded-xl text-xs outline-none"
          />
          <button
            type="submit"
            :disabled="!secretCodeInput.trim() || isRedeeming"
            class="px-5 py-3 rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-400 text-slate-950 font-extrabold text-xs cursor-pointer border-none disabled:opacity-50"
          >
            {{ isRedeeming ? 'Verifica...' : 'Decifra Secret Quest' }}
          </button>
        </form>

        <div
          v-if="feedbackMsg"
          class="p-3.5 rounded-xl text-xs font-bold border"
          :class="feedbackOk ? 'bg-emerald-500/15 border-emerald-500/45 text-emerald-300' : 'bg-amber-500/15 border-amber-500/45 text-amber-200'"
        >
          {{ feedbackMsg }}
        </div>
      </section>

      <!-- LISTA QUEST -->
      <div v-if="isLoading" class="text-center py-10 text-cyan-400 text-xs animate-pulse">
        Caricamento Quest dal Kernel Pure SQL...
      </div>

      <section v-else class="grid grid-cols-1 md:grid-cols-2 gap-6">
        <article
          v-for="q in quests"
          :key="q.id"
          class="bg-[#080e1e] rounded-2xl p-6 border flex flex-col justify-between gap-4 transition-all"
          :class="
            q.completed
              ? 'border-emerald-500/60 shadow-[0_0_20px_rgba(16,185,129,0.08)]'
              : q.quest_type === 'secret'
                ? 'border-violet-500/45'
                : 'border-slate-800'
          "
        >
          <div class="space-y-3">
            <div class="flex items-center justify-between gap-2 flex-wrap">
              <span
                class="px-2.5 py-0.5 rounded text-[10px] font-black uppercase border"
                :class="
                  q.quest_type === 'secret'
                    ? 'bg-violet-500/15 text-violet-300 border-violet-500/40'
                    : 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40'
                "
              >
                {{ q.quest_type }} QUEST
              </span>

              <span class="px-2.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/40 text-amber-300 text-xs font-extrabold">
                +{{ q.xp_reward }} XP {{ q.badge_slug ? `+ Badge ${q.badge_slug}` : '' }}
              </span>
            </div>

            <h2 class="text-lg font-extrabold text-white font-sans m-0">{{ q.title }}</h2>
            <p class="text-xs text-slate-300 font-sans m-0 leading-relaxed">{{ q.description }}</p>
          </div>

          <div class="pt-3 border-t border-slate-800/80 flex items-center justify-between gap-2">
            <span v-if="q.completed" class="text-xs font-extrabold text-emerald-400">
              ✅ COMPLETATA
            </span>
            <NuxtLink
              v-else-if="q.action_url && !q.action_url.startsWith('#')"
              :to="q.action_url"
              class="text-xs font-bold text-cyan-300 hover:text-emerald-300 no-underline"
            >
              Vai all'obiettivo &rarr;
            </NuxtLink>
            <span v-else class="text-[11px] text-violet-300">
              🔍 Cerca la chiave nel Footer
            </span>

            <button
              v-if="!q.completed && !q.requires_secret_code"
              type="button"
              :disabled="isRedeeming"
              @click="redeemQuest(q.id)"
              class="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold cursor-pointer border-none disabled:opacity-50"
            >
              Verifica &amp; Riscatta
            </button>
          </div>
        </article>
      </section>
    </div>
	<!-- CIRCUITO DKP ADS + ACQUISTA SPAZIO (ORIZZONTALE) -->
<DkpAdsWidget
      placement="feedInline"
      layout="horizontal"
      :limit="3"
      :show-advertise-link="true"
    />
  </DkpLayout>
</template>