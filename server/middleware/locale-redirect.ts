// server/middleware/locale-redirect.ts
import { defineEventHandler, sendRedirect } from 'h3'

const IT_PREFIX_RE = /^\/it(?=\/|$|\?)/i
const UPPER_ALT_RE = /^\/(EN|ES|FR|DE|JA|ZH|PT|PL)(?=\/|$|\?)/

export default defineEventHandler((event) => {
  const rawUrl = event.node.req.url || '/'
  if (rawUrl.startsWith('/api/') || rawUrl.startsWith('/_nuxt/') || rawUrl.startsWith('/__nuxt')) {
    return
  }

  // L'italiano è la lingua ufficiale alla root /: /it e /it/** -> 301 senza prefisso
  if (IT_PREFIX_RE.test(rawUrl)) {
    const rest = rawUrl.slice(3)
    const target = !rest ? '/' : (rest.startsWith('?') ? `/${rest}` : (rest.startsWith('/') ? rest : `/${rest}`))
    if (!target.startsWith('//')) {
      return sendRedirect(event, target, 301)
    }
  }

  // Normalizza eventuali prefissi lingua maiuscoli (/EN/blog/... -> /en/blog/...)
  const upperMatch = rawUrl.match(UPPER_ALT_RE)
  if (upperMatch && upperMatch[1] !== upperMatch[1]!.toLowerCase()) {
    const lowerPrefix = `/${upperMatch[1]!.toLowerCase()}`
    const target = `${lowerPrefix}${rawUrl.slice(upperMatch[0].length)}`
    if (!target.startsWith('//')) {
      return sendRedirect(event, target, 301)
    }
  }
})