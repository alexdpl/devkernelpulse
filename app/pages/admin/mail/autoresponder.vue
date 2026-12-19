<script setup lang="ts">
import AutoresponderPage from '~/pages/admin/autoresponder.vue'
useHead({ meta: [{ name: 'robots', content: 'noindex,nofollow' }] })

definePageMeta({
  middleware: 'admin-only'
})
</script>

<template>
  <AutoresponderPage />
</template>