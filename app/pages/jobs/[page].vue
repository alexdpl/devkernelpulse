<!-- app/pages/jobs/[page].vue -->
<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'

const route = useRoute()
const pageNum = computed(() => Math.max(1, parseInt(String(route.params.page || '1'), 10) || 1))

useDkpSeo({
  title: 'Tech Jobs \u2014 DevKernelPulse',
  description: 'Offerte di lavoro per software engineer, AI architect e DevOps selezionate su DevKernelPulse.',
  noindex: true,
  canonicalPath: '/jobs'
})

await navigateTo(pageNum.value > 1 ? `/jobs?page=${pageNum.value}` : '/jobs', {
  redirectCode: 301,
  replace: true
})
</script>

<template>
  <div class="p-8 text-center font-mono text-xs text-slate-400">Reindirizzamento a Tech Jobs...</div>
</template>
