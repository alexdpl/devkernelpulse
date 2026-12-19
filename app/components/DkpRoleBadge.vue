<!-- app/components/DkpRoleBadge.vue -->
<script setup lang="ts">
import { computed } from 'vue'
import { getRoleMeta, normalizeDkpRole } from '~/utils/rbac'

const props = defineProps<{
  role?: string | null
  username?: string | null
  isBot?: boolean
  botSpecialty?: string | null
  showUserRole?: boolean
}>()

const isSentinel = computed(() => {
  const u = String(props.username || '').toLowerCase()
  return Boolean(props.isBot) || ['sentinel_ai', 'guardian_bot', 'snippet_master', 'security_watch', 'sentinel_archguard', 'sentinel_dockeeper'].includes(u)
})

const normalized = computed(() => normalizeDkpRole(props.role, props.username))
const meta = computed(() => getRoleMeta(props.role, props.username))

const shouldRender = computed(() => {
  if (isSentinel.value) return true
  if (normalized.value === 'USER' && !props.showUserRole) return false
  return true
})
</script>

<template>
  <span
    v-if="isSentinel"
    :title="botSpecialty || 'DKP Autonomous Sentinel'"
    class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-950/90 border border-emerald-500/50 text-emerald-300 font-mono text-[10px] font-extrabold uppercase tracking-wider select-none"
  >
    <span>🤖</span>
    <span>SENTINEL AI</span>
  </span>
  <span
    v-else-if="shouldRender"
    :title="meta.description"
    :class="[
      'inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border font-mono text-[10px] font-extrabold uppercase tracking-wider select-none',
      meta.badgeClasses
    ]"
  >
    <span>{{ meta.icon }}</span>
    <span>{{ meta.badgeText }}</span>
  </span>
</template>
