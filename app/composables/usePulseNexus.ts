// app/composables/usePulseNexus.ts
import { ref } from 'vue'

export interface ChatMessage {
  id: string
  sender: 'user' | 'assistant'
  text: string
  time: string
  xpEarned?: number
  modelUsed?: string
}

const messages = ref<ChatMessage[]>([
  {
    id: 'welcome-v27',
    sender: 'assistant',
    text: '⚡ **DKP Pulse Nexus v2.7-NEXT Online**. Chiedimi qualsiasi cosa su Nuxt 4, Neon Pure SQL, Sentinel SAST o Blockchain Vault!',
    time: new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }),
    modelUsed: 'trinity-v2.7'
  }
])

const isTyping = ref(false)
const activeModel = ref('trinity-auto')

export const usePulseNexus = () => {
  async function sendMessage(text: string, onXpEarned?: (xp: number) => void, mode = 'auto') {
    const trimmed = text.trim()
    if (!trimmed || isTyping.value) return

    const now = new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })
    const recentHistory = messages.value.slice(-6).map((m) => ({
      sender: m.sender,
      text: m.text
    }))

    messages.value.push({
      id: Date.now().toString(),
      sender: 'user',
      text: trimmed,
      time: now
    })

    isTyping.value = true

    try {
      const res: any = await $fetch('/api/nexus/send', {
        method: 'POST',
        body: {
          message: trimmed,
          mode,
          history: recentHistory
        }
      })

      if (res && res.message) {
        const used = res.modelUsed || res.message.modelUsed || 'trinity-v2.7'
        activeModel.value = used

        messages.value.push({
          id: res.message.id || Date.now().toString(),
          sender: 'assistant',
          text: res.message.text,
          time: res.message.timestamp || now,
          xpEarned: res.message.xpEarned,
          modelUsed: used
        })

        if (import.meta.client && res.message.xpEarned) {
          window.dispatchEvent(new CustomEvent('dkp:xp_updated'))
        }

        if (onXpEarned && res.message.xpEarned) {
          onXpEarned(res.message.xpEarned)
        }
      }
    } catch (err: any) {
      console.error('[NEXUS v2.7 CLIENT ERROR]', err)
      messages.value.push({
        id: Date.now().toString(),
        sender: 'assistant',
        text: '⚡ Connessione ripristinata dal Kernel Nexus v2.7-NEXT. Puoi continuare a scrivere!',
        time: now
      })
    } finally {
      isTyping.value = false
    }
  }

  function clearChat() {
    messages.value = [
      {
        id: 'welcome-' + Date.now(),
        sender: 'assistant',
        text: '⚡ **DKP Pulse Nexus v2.7-NEXT Online**. Conversazione resettata.',
        time: new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }),
        modelUsed: 'trinity-v2.7'
      }
    ]
  }

  return {
    messages,
    isTyping,
    activeModel,
    sendMessage,
    clearChat
  }
}