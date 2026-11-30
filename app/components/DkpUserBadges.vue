<!-- app/components/DkpUserBadges.vue -->
<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  badges: Array<string | { name?: string; badge_name?: string; title?: string }>
  compact?: boolean
}>()

const normalizedList = computed(() => {
  if (!Array.isArray(props.badges)) return []
  const cleaned = props.badges
    .map((b) => (typeof b === 'string' ? b : b?.name || b?.badge_name || b?.title || ''))
    .map((s) => String(s || '').trim())
    .filter(Boolean)
  return Array.from(new Set(cleaned))
})

function resolveBadgeStyle(label: string) {
  const s = String(label || '').toLowerCase()

  // Oro / Amber: VIP, Admin, Founding, Council, Veteran
  if (
    s.includes('founding') ||
    s.includes('admin') ||
    s.includes('veteran') ||
    s.includes('vip') ||
    s.includes('council')
  ) {
    return {
      icon: '👑',
      classes: 'bg-amber-500/15 border-amber-400/60 text-amber-200 shadow-[0_0_10px_rgba(245,158,11,0.18)]'
    }
  }

  // Viola / Violet: Architect, Sentinel, Security, Auditor, Hunter
  if (
    s.includes('hunter') ||
    s.includes('sentinel') ||
    s.includes('architect') ||
    s.includes('security') ||
    s.includes('auditor')
  ) {
    return {
      icon: '🛡️',
      classes: 'bg-violet-500/15 border-violet-400/60 text-violet-200'
    }
  }

  // Cyan: Neon, Pioneer, Explorer, Loyal, Verified, Sponsor, Enterprise
  if (
    s.includes('neon') ||
    s.includes('loyal') ||
    s.includes('explorer') ||
    s.includes('pioneer') ||
    s.includes('verified') ||
    s.includes('sponsor') ||
    s.includes('enterprise')
  ) {
    return {
      icon: '💠',
      classes: 'bg-cyan-500/15 border-cyan-400/60 text-cyan-200 shadow-[0_0_10px_rgba(34,211,238,0.15)]'
    }
  }

  // Emerald: Vault Master, Top Debater, Builder, Traguardi tecnici
  return {
    icon: '⚡',
    classes: 'bg-emerald-500/15 border-emerald-400/60 text-emerald-200'
  }
}
</script>

<template>
  <div v-if="normalizedList.length > 0" class="inline-flex flex-wrap items-center gap-1.5 font-mono">
    <span
      v-for="b in normalizedList"
      :key="b"
      :class="[
        'inline-flex items-center gap-1 rounded-lg border font-bold',
        compact ? 'px-2 py-0.5 text-[10px]' : 'px-3 py-1 text-xs',
        resolveBadgeStyle(b).classes
      ]"
    >
      <span>{{ resolveBadgeStyle(b).icon }}</span>
      <span>{{ b }}</span>
    </span>
  </div>
</template>