<!-- app/pages/nodes/[slug].vue -->
<script setup lang="ts">
const route = useRoute()
const rawSlug = String(route.params.slug || '').trim().toLowerCase().replace(/^(n\/)+/i, '')
const targetPath = !rawSlug || rawSlug === 'n' || rawSlug === 'thread' || rawSlug === 'post'
  ? '/nodes'
  : `/nodes/n/${encodeURIComponent(rawSlug)}`

await navigateTo(
  { path: targetPath, query: route.query, hash: route.hash },
  { redirectCode: 301, replace: true }
)
</script>

<template>
  <div />
</template>