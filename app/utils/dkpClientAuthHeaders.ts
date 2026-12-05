export function getDkpClientAuthHeaders(): Record<string, string> {
  if (!import.meta.client) return {}
  const headers: Record<string, string> = {}

  const storageKeys = [
    'dkp_auth_token',
    'dkp_session_user',
    'dkp_user',
    'user',
    'dkp_token',
    'dkp_session',
    'auth_token',
    'token'
  ]

  // 1. Legge da localStorage e sessionStorage
  for (const key of storageKeys) {
    let raw: string | null = null
    try {
      raw = localStorage.getItem(key) || sessionStorage.getItem(key)
    } catch {}
    if (!raw || !raw.trim()) continue
    const val = raw.trim()

    if (key === 'dkp_auth_token' || val.split('.').length === 2 || val.split('.').length === 3 || val.startsWith('dkp_')) {
      headers['x-dkp-token'] = val
      if (!headers['Authorization']) {
        headers['Authorization'] = `Bearer ${val}`
      }
    }

    if (val.startsWith('{')) {
      try {
        const parsed = JSON.parse(val)
        const u = parsed?.user || parsed
        if (u?.id || u?.userId || u?.email || u?.username) {
          headers['x-dkp-user'] = JSON.stringify({
            id: u.id || u.userId || null,
            username: u.username || null,
            email: u.email || null
          })
        }
        const nestedTok = parsed?.token || parsed?.accessToken || parsed?.authToken
        if (typeof nestedTok === 'string' && nestedTok.trim()) {
          headers['x-dkp-token'] = nestedTok.trim()
          if (!headers['Authorization']) {
            headers['Authorization'] = `Bearer ${nestedTok.trim()}`
          }
        }
      } catch {}
    }
  }

  // 2. Fallback diretto sugli stati reattivi Nuxt (useState)
  if (!headers['x-dkp-user']) {
    try {
      for (const stKey of ['dkp_user', 'user']) {
        const st = useState<any>(stKey)
        const u = st?.value?.user || st?.value
        if (u && typeof u === 'object' && (u.id || u.username || u.email)) {
          headers['x-dkp-user'] = JSON.stringify({
            id: u.id || u.userId || null,
            username: u.username || null,
            email: u.email || null
          })
          break
        }
      }
    } catch {}
  }

  return headers
}
