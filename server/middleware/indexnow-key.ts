import { defineEventHandler, setResponseHeader } from 'h3'

export default defineEventHandler((event) => {
  const config = useRuntimeConfig(event)
  const key = (config.indexNowKey || process.env.NUXT_INDEXNOW_KEY || '').trim()
  if (!key) return

  if (event.path === `/${key}.txt`) {
    setResponseHeader(event, 'Content-Type', 'text/plain; charset=utf-8')
    setResponseHeader(event, 'Cache-Control', 'public, max-age=86400')
    return key
  }
})