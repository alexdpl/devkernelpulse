<!-- app/pages/docs/gamification.vue -->
<script setup lang="ts">
import DkpAdsWidget from '~/components/ads/DkpAdsWidget.vue'

useDkpSeo({
  title: 'Docs: DKP Gamification System XP, $PULSE & API Keys — v2.8.0-PURE-SQL-NEXT',
  description: 'Guida completa alla Gamification DKP: tabella XP, $PULSE, API Key Pass riscattabili, Founding Members #001-#100, Streak e Shop Fast-Track.',
  type: 'article',
  canonicalPath: '/docs/gamification'
})

const xpTable = [
  { action: 'Post Tecnico Originale (Blog Editorial)', xp: '+150 XP', detail: 'Articolo tecnico pubblicato • Sblocca Badge First Kernel Commit al 1° post', tone: 'text-emerald-400' },
  { action: 'Thread Tecnico Originale (DKP Nodes)', xp: '+50 XP', detail: 'Nuova discussione tecnica nei 10 Macro-Nodi', tone: 'text-cyan-300' },
  { action: 'Reply Utile (Commento Tecnico)', xp: '+15 XP', detail: 'Risposta tecnica costruttiva nei thread o articoli', tone: 'text-cyan-300' },
  { action: 'Reply Accettato (Soluzione)', xp: '+15 XP', detail: 'Risposta contrassegnata come soluzione risolutiva', tone: 'text-emerald-400' },
  { action: 'Quest Completata (Standard / Secret)', xp: '+50 / +100 XP', detail: 'Missioni attive su /quests • Sblocca Badge dedicati (es. Explorer)', tone: 'text-violet-300' },
  { action: 'Bug Report Verificato', xp: '+150 XP', detail: 'Segnalazione bug confermata • Sblocca Badge Bug Hunter', tone: 'text-violet-300' },
  { action: 'Streak 7 Giorni Consecutivi', xp: '+150 XP', detail: 'Bonus automatico erogato dal Cron giornaliero', tone: 'text-amber-300' },
  { action: 'Like / Upvote Ricevuto', xp: '0 XP', detail: 'Non accredita XP: aumenta esclusivamente visibilità e ranking algoritmico', tone: 'text-slate-400' }
]

const faqs = [
  {
    q: 'Come si calcola l’XP e come si sale di livello?',
    a: 'Il saldo XP nel tuo Wallet Pure SQL somma gli XP guadagnati tramite contributi tecnici (Post +150 XP, Thread +50 XP, Reply/Soluzione +15 XP, Bug Report +150 XP, Quest +50/+100 XP, Streak 7gg +150 XP) e gli XP acquistati nello Shop. Ogni 250 XP avanzi di 1 Livello pubblico fino al grado S-TIER ARCHITECT.'
  },
  {
    q: 'I badge sono trasferibili o duplicabili?',
    a: 'No. Ogni badge è legato in modo permanente al tuo user_id nel database PostgreSQL e non è trasferibile. I 100 badge Founding Member (#001–#100) hanno flag is_unique = TRUE e una supply bloccata a 100 esemplari numerati irrepetibili.'
  },
  {
    q: 'Come acquisto XP e dove consulto lo storico?',
    a: 'Puoi acquistare pacchetti XP in /shop (filtro "Pacchetti XP") oppure cliccando "Acquista XP" direttamente nel Wallet della tua Dashboard (/user/dashboard?tab=gamification). Il registro mostra in tempo reale il totale, gli XP Guadagnati e gli XP Acquistati.'
  },
  {
    q: 'I Like danno XP?',
    a: 'No. I Like e gli Upvote danno 0 XP per evitare farming artificiale: servono esclusivamente ad aumentare la visibilità e il posizionamento nel ranking dei contenuti più apprezzati.'
  }
]
</script>

<template>
  <DkpLayout
    title="Docs — DKP Gamification System XP"
    subtitle="Economia XP verificabile, Badge colorati, Founding Members #001-#100, Streak & Quests"
    :show-sidebar-ads="true"
  >
    <div class="max-w-5xl mx-auto py-8 pb-20 px-4 sm:px-6 flex flex-col gap-8 font-sans text-slate-200">
      <!-- HERO DOCS -->
      <header class="bg-[#080e1e] border border-emerald-500/35 rounded-3xl p-6 sm:p-10 space-y-4 shadow-2xl">
        <div class="flex flex-wrap items-center gap-2 font-mono text-xs">
          <span class="px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 font-extrabold">
            DOCS &bull; DKP GAMIFICATION v2.8
          </span>
          <NuxtLink to="/user/dashboard?tab=gamification" class="px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-300 font-bold no-underline">
            ⚡ Il Mio Wallet XP
          </NuxtLink>
          <NuxtLink to="/shop?category=xp_packs" class="px-3 py-1 rounded-full bg-cyan-500/15 border border-cyan-500/40 text-cyan-300 font-bold no-underline">
            🛒 Acquista XP
          </NuxtLink>
          <NuxtLink to="/quests" class="px-3 py-1 rounded-full bg-violet-500/15 border border-violet-500/40 text-violet-300 font-bold no-underline">
            🧭 Quests
          </NuxtLink>
          <NuxtLink to="/user/dashboard?tab=bounties" class="px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/50 text-amber-200 font-extrabold no-underline">
            🎯 Bounties &amp; $PULSE
          </NuxtLink>
        </div>

        <h1 class="text-2xl sm:text-4xl font-black text-white m-0">
          DKP Gamification System XP, Badges &amp; Quests
        </h1>

        <p class="text-sm sm:text-base text-slate-300 leading-relaxed m-0">
          DevKernelPulse integra un’economia <strong class="text-emerald-400">Pure SQL</strong> trasparente e verificabile: ogni contributo tecnico genera XP, sblocca Badge permanenti nei 4 colori DKP e alimenta il tuo rango nella community.
        </p>
      </header>

      <!-- 1. TABELLA PUNTI XP -->
      <section class="bg-[#080e1e] border border-cyan-500/30 rounded-2xl p-6 space-y-4">
        <h2 class="text-lg sm:text-xl font-black text-cyan-300 font-mono m-0">1. Tabella Ufficiale dei Punti XP</h2>
        <div class="overflow-x-auto bg-[#030712] border border-slate-800 rounded-xl font-mono text-xs">
          <table class="w-full text-left border-collapse">
            <thead>
              <tr class="bg-[#090e1c] border-b border-slate-800 text-slate-400 uppercase text-[10px]">
                <th class="p-3.5">Azione / Contributo</th>
                <th class="p-3.5">Ricompensa XP</th>
                <th class="p-3.5">Effetto &amp; Regole</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-800/70">
              <tr v-for="row in xpTable" :key="row.action">
                <td class="p-3.5 font-bold text-white font-sans">{{ row.action }}</td>
                <td :class="['p-3.5 font-black whitespace-nowrap', row.tone]">{{ row.xp }}</td>
                <td class="p-3.5 text-slate-300">{{ row.detail }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- 2. FOUNDING MEMBERS & STREAK -->
      <section class="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div class="bg-[#080e1e] border border-amber-500/35 rounded-2xl p-6 space-y-3">
          <span class="px-2.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/40 text-amber-300 font-mono text-[10px] font-black">
            EDIZIONE LIMITATA &bull; #001–#100
          </span>
          <h2 class="text-lg font-black text-white m-0">👑 Founding Members (#001–#100)</h2>
          <p class="text-xs sm:text-sm text-slate-300 leading-relaxed m-0">
            I primi 100 contributori storici ricevono un badge Oro unico numerato da <code>#001</code> a <code>#100</code>, permanente, non trasferibile e visibile nei profili e accanto al nome utente nei post.
          </p>
        </div>

        <div class="bg-[#080e1e] border border-violet-500/35 rounded-2xl p-6 space-y-3">
          <span class="px-2.5 py-0.5 rounded bg-violet-500/15 border border-violet-500/40 text-violet-300 font-mono text-[10px] font-black">
            CRON GIORNALIERO
          </span>
          <h2 class="text-lg font-black text-white m-0">🔥 Sistema Streak &amp; Fedeltà</h2>
          <ul class="text-xs sm:text-sm text-slate-300 space-y-1.5 pl-4 m-0">
            <li><strong class="text-emerald-400">7 giorni consecutivi:</strong> +150 XP accreditati automaticamente.</li>
            <li><strong class="text-cyan-300">30 giorni consecutivi:</strong> Badge ufficiale <strong>Loyal Member</strong>.</li>
            <li><strong class="text-amber-300">100 giorni consecutivi:</strong> Badge leggendario <strong>DKP Veteran</strong>.</li>
          </ul>
        </div>
      </section>

      <!-- 3. GUIDA ACQUISTO XP & WALLET -->
      <section class="bg-[#080e1e] border border-emerald-500/30 rounded-2xl p-6 space-y-3">
        <h2 class="text-lg sm:text-xl font-black text-emerald-300 font-mono m-0">2. Guida all'Acquisto XP nello Shop &amp; Gestione Wallet</h2>
        <p class="text-xs sm:text-sm text-slate-300 leading-relaxed m-0">
          Nella sezione <strong>Pacchetti XP</strong> dello <NuxtLink to="/shop?category=xp_packs" class="text-cyan-300 underline">Shop DKP</NuxtLink> o tramite il pulsante <strong>Acquista XP</strong> nel tuo <NuxtLink to="/user/dashboard?tab=gamification" class="text-emerald-300 underline">Wallet Dashboard</NuxtLink>, puoi ricaricare istantaneamente il tuo saldo tramite Stripe o PayPal con transazione atomica su PostgreSQL. Il registro separa sempre gli <strong>XP Guadagnati</strong> dagli <strong>XP Acquistati</strong>.
        </p>
      </section>

      <!-- 3. $PULSE & API KEY PASS (FREEMIUM PLAY-TO-BUILD) -->
      <section class="bg-[#080e1e] border border-amber-500/35 rounded-2xl p-6 space-y-4">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 class="text-lg sm:text-xl font-black text-amber-300 font-mono m-0">3. Economia $PULSE &amp; API Key Pass</h2>
          <NuxtLink to="/user/dashboard?tab=bounties" class="text-xs font-mono font-extrabold text-amber-200 underline">
            Vai all'Arena Bounties →
          </NuxtLink>
        </div>
        <p class="text-xs sm:text-sm text-slate-300 leading-relaxed m-0">
          Con DKP scegli tu come scalare: accumula <strong class="text-amber-300">$PULSE</strong> risolvendo taglie su <NuxtLink to="/bounties" class="text-cyan-300 underline">/bounties</NuxtLink> e convertili in licenze API reali (visibili subito in <NuxtLink to="/user/dashboard?tab=api" class="text-emerald-300 underline">API Console</NuxtLink>), oppure salta il grind dallo <NuxtLink to="/shop" class="text-cyan-300 underline">Shop Fast-Track</NuxtLink>.
        </p>
        <div class="overflow-x-auto bg-[#030712] border border-slate-800 rounded-xl font-mono text-xs">
          <table class="w-full text-left border-collapse">
            <thead>
              <tr class="bg-[#090e1c] border-b border-slate-800 text-slate-400 uppercase text-[10px]">
                <th class="p-3.5">Pass API Key</th>
                <th class="p-3.5">Quota / Durata</th>
                <th class="p-3.5">Costo $PULSE</th>
                <th class="p-3.5">Bonus XP &amp; Badge</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-800/70">
              <tr>
                <td class="p-3.5 font-bold text-white">API Key Dev Boost (PRO)</td>
                <td class="p-3.5 text-slate-300">5.000 req · 14 giorni</td>
                <td class="p-3.5 text-amber-300 font-black">120 $PULSE</td>
                <td class="p-3.5 text-cyan-300">+75 XP · API Grinder</td>
              </tr>
              <tr>
                <td class="p-3.5 font-bold text-white">API Key PRO Pass</td>
                <td class="p-3.5 text-slate-300">25.000 req · 30 giorni</td>
                <td class="p-3.5 text-amber-300 font-black">350 $PULSE</td>
                <td class="p-3.5 text-emerald-400">+200 XP · Pro Grinder</td>
              </tr>
              <tr>
                <td class="p-3.5 font-bold text-white">API Key PRO Season Pass</td>
                <td class="p-3.5 text-slate-300">25.000 req · 90 giorni</td>
                <td class="p-3.5 text-amber-300 font-black">900 $PULSE</td>
                <td class="p-3.5 text-violet-300">+500 XP · Season Architect</td>
              </tr>
              <tr>
                <td class="p-3.5 font-bold text-white">API Key Enterprise Sandbox</td>
                <td class="p-3.5 text-slate-300">100.000 req · 30 giorni</td>
                <td class="p-3.5 text-amber-300 font-black">1.800 $PULSE</td>
                <td class="p-3.5 text-amber-200">+1.000 XP · Kernel Sovereign</td>
              </tr>
              <tr>
                <td class="p-3.5 font-bold text-white">Licenza DKP SDK Enterprise</td>
                <td class="p-3.5 text-slate-300">100.000 req · 30 giorni</td>
                <td class="p-3.5 text-amber-300 font-black">2.000 $PULSE</td>
                <td class="p-3.5 text-emerald-300">+500 XP · SDK Enterprise</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- 4. FAQ DEDICATE -->
      <section class="bg-[#080e1e] border border-slate-800 rounded-2xl p-6 space-y-4">
        <h2 class="text-lg font-black text-white font-mono m-0">4. Domande Frequenti (FAQ Gamification)</h2>
        <div class="space-y-3">
          <div v-for="item in faqs" :key="item.q" class="bg-[#030712] border border-slate-800 rounded-xl p-4 space-y-1.5">
            <h3 class="text-sm font-bold text-cyan-300 m-0">{{ item.q }}</h3>
            <p class="text-xs sm:text-sm text-slate-300 leading-relaxed m-0">{{ item.a }}</p>
          </div>
        </div>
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