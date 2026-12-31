// app/composables/useApiKeys.ts
import { ref } from 'vue'

export function useApiKeys() {
  const apiKeys = ref<any[]>([])
  const loading = ref(false)

  async function fetchKeys() {
    loading.value = true
    try {
      const res: any = await $fetch('/api/user/keys')
      apiKeys.value = res.data || []
    } catch (err) {
      console.error('Errore durante il recupero delle API Keys:', err)
    } finally {
      loading.value = false
    }
  }

  async function generateKey(name: string, role = 'FREE') {
    const res: any = await $fetch('/api/user/keys/generate', {
      method: 'POST',
      body: { name, role }
    })
    if (res?.success && res?.keyData) {
      apiKeys.value.unshift(res.keyData)
    }
    return res // Contiene res.rawApiKey per la visualizzazione unica
  }

  async function revokeKey(id: number | string) {
    const numericId = Number(id)
    const res: any = await $fetch('/api/user/keys/revoke', {
      method: 'POST',
      body: { id: Number.isSafeInteger(numericId) && numericId > 0 ? numericId : id }
    })
    if (res?.success) {
      apiKeys.value = apiKeys.value.map((k) =>
        String(k.id) === String(id) ? { ...k, status: 'REVOKED' } : k
      )
    }
    return res
  }

  return {
    apiKeys,
    loading,
    fetchKeys,
    generateKey,
    revokeKey
  }
}
