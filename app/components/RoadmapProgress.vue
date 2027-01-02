<!-- app/components/RoadmapProgress.vue -->
<script setup lang="ts">
import { computed } from 'vue'

interface RoadmapPayload {
  overallCompletion?: number | null
  completion?: number | null
}

const props = withDefaults(
  defineProps<{
    completion?: number | null
  }>(),
  {
    completion: null
  }
)

const { data: roadmap, error } = await useFetch<RoadmapPayload | null>('/api/roadmap', {
  key: 'dkp-roadmap-progress',
  default: () => null
})

function toValidPct(val: unknown): number | null {
  return typeof val === 'number' && Number.isFinite(val)
    ? Math.max(0, Math.min(100, Math.round(val)))
    : null
}

const pct = computed<number | null>(() => {
  const propVal = toValidPct(props.completion)
  if (propVal !== null) return propVal
  if (error.value) return null
  return toValidPct(roadmap.value?.overallCompletion) ?? toValidPct(roadmap.value?.completion)
})
</script>

<template>
  <section class="dkp-progress-widget font-sans" aria-label="Avanzamento Roadmap 2027 ecosistema DKP">
    <div class="row">
      <span class="label">🚀 Ecosistema DKP <span class="version-tag font-mono">v2.8.0-PURE-SQL-NEXT</span></span>
      <NuxtLink
        v-if="pct !== null"
        to="/roadmap"
        class="pct font-mono"
        title="Apri Roadmap 2027"
      >
        {{ pct }}%
      </NuxtLink>
      <NuxtLink
        v-else
        to="/roadmap"
        class="pct pct-unavailable font-mono"
        title="Apri Roadmap 2027"
      >
        Avanzamento non disponibile
      </NuxtLink>
    </div>
    <div
      v-if="pct !== null"
      class="track"
      role="progressbar"
      :aria-valuenow="pct"
      aria-valuemin="0"
      aria-valuemax="100"
      :aria-valuetext="`${pct}% completato`"
    >
      <div class="fill" :style="{ width: pct + '%' }"></div>
    </div>
    <div v-else class="track track-unavailable" aria-hidden="true"></div>
  </section>
</template>

<style scoped>
.dkp-progress-widget {
  width: 100%;
  max-width: 480px;
  margin: 0 auto;
  padding: 1rem 1.25rem;
  background: #090d16;
  border: 1px solid #1e293b;
  border-radius: 12px;
  box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.4);
}
.row {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 0.35rem 0.75rem;
  margin-bottom: .6rem;
  font-size: .85rem;
  font-weight: 700;
  color: #cbd5e1;
}
.version-tag {
  font-size: 0.7rem;
  color: #38bdf8;
  background: rgba(56, 189, 248, 0.1);
  border: 1px solid rgba(56, 189, 248, 0.25);
  padding: 0.1rem 0.4rem;
  border-radius: 6px;
  margin-left: 0.25rem;
}
.pct {
  color: #00dc82;
  text-decoration: none;
  font-weight: 800;
}
.pct-unavailable {
  color: #94a3b8;
  font-weight: 600;
  font-size: 0.72rem;
}
.pct:hover {
  text-decoration: underline;
}
.track {
  height: 6px;
  background: #1e293b;
  border-radius: 999px;
  overflow: hidden;
}
.track-unavailable {
  opacity: 0.45;
}
.fill {
  height: 100%;
  background: linear-gradient(90deg, #38bdf8, #00dc82);
  border-radius: 999px;
  transition: width .6s cubic-bezier(0.16, 1, 0.3, 1);
}
</style>