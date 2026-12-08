export interface IndexNowResult {
  ok: boolean
  submitted: number
  status?: number
  message: string
}

export async function submitUrlsToIndexNow(rawUrls: string[]): Promise<IndexNowResult> {
  const config = useRuntimeConfig()
  const key = (config.indexNowKey || process.env.NUXT_INDEXNOW_KEY || '').trim()
  const siteUrl = (config.public?.siteUrl || 'https://devkernelpulse.org').replace(/\/+$/, '')

  if (!key) {
    return { ok: false, submitted: 0, message: 'NUXT_INDEXNOW_KEY non configurata' }
  }

  const host = new URL(siteUrl).host
  const urlList = Array.from(
    new Set(
      rawUrls
        .map((u) => u.trim())
        .filter(Boolean)
        .map((u) =>
          u.startsWith('http://') || u.startsWith('https://')
            ? u
            : `${siteUrl}${u.startsWith('/') ? '' : '/'}${u}`
        )
        .filter((u) => {
          try {
            return new URL(u).host === host
          } catch {
            return false
          }
        })
    )
  ).slice(0, 10000)

  if (urlList.length === 0) {
    return { ok: false, submitted: 0, message: 'Nessun URL valido per questo dominio' }
  }

  const response = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({
      host,
      key,
      keyLocation: `${siteUrl}/${key}.txt`,
      urlList
    })
  })

  if (response.status === 200 || response.status === 202) {
    return {
      ok: true,
      submitted: urlList.length,
      status: response.status,
      message: `Inviati ${urlList.length} URL a IndexNow (HTTP ${response.status})`
    }
  }

  const errText = await response.text().catch(() => '')
  return {
    ok: false,
    submitted: 0,
    status: response.status,
    message: `Errore IndexNow HTTP ${response.status}: ${errText || response.statusText}`
  }
}