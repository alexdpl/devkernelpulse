export default defineNuxtPlugin(() => {
  if (!import.meta.client) return

  const router = useRouter()
  let lastPath = ''
  let lastSentAt = 0

  const sendPing = (path?: string, force = false) => {
    try {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
      const targetPath = path || router.currentRoute.value.fullPath || '/'
      const now = Date.now()

      if (!force && targetPath === lastPath && now - lastSentAt < 45000) return
      lastPath = targetPath
      lastSentAt = now

      const payload = JSON.stringify({ path: targetPath })

      if (typeof window !== 'undefined' && typeof window.fetch === 'function') {
        window.fetch('/api/telemetry/ping', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payload,
          keepalive: true,
          credentials: 'same-origin'
        }).catch(() => {})
      }
    } catch {
      // Ignora abort di navigazione / HMR
    }
  }

  setTimeout(() => sendPing(undefined, true), 1200)

  router.afterEach((to) => {
    sendPing(to.fullPath, false)
  })

  const intervalId = window.setInterval(() => {
    sendPing(undefined, false)
  }, 180000)

  window.addEventListener('beforeunload', () => {
    window.clearInterval(intervalId)
  })
})