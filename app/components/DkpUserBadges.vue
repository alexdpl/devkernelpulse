<!-- app/components/DkpUserBadges.vue -->
<script setup lang="ts">
defineProps<{
  badges: string[]
  compact?: boolean
}>()

function resolveBadgeStyle(label: string) {
  const s = String(label || '').toLowerCase()
  if (s.includes('founding') || s.includes('admin') || s.includes('veteran') || s.includes('vip')) {
    return {
      icon: '👑',
      classes: 'bg-amber-500/15 border-amber-400/60 text-amber-200 shadow-[0_0_10px_rgba(245,158,11,0.15)]'
    }
  }
  if (s.includes('hunter') || s.includes('sentinel') || s.includes('architect')) {
    return {
      icon: '🛡️',
      classes: 'bg-violet-500/15 border-violet-400/60 text-violet-200'
    }
  }
  if (s.includes('loyal') || s.includes('explorer') || s.includes('pioneer')) {
    return {
      icon: '🧭',
      classes: 'bg-cyan-500/15 border-cyan-400/60 text-cyan-200'
    }
  }
  return {
    icon: '⚡',
    classes: 'bg-emerald-500/15 border-emerald-400/60 text-emerald-200'
  }
}
</script>

<template>
  <div v-if="badges && badges.length > 0" class="inline-flex flex-wrap items-center gap-1.5 font-mono">
    <span
      v-for="b in badges"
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