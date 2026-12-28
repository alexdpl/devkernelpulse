// server/plugins/security-headers.ts
import { getRequestURL, getResponseHeader, setResponseHeader } from 'h3'

const REPORT_ONLY_CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://js.puter.com https://js.stripe.com https://www.paypal.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  "connect-src 'self' https:",
  "frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com https://player.vimeo.com https://js.stripe.com https://www.paypal.com",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'self'"
].join('; ')

export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('beforeResponse', (event) => {
    const res = event.node?.res
    if (res?.headersSent) return

    try {
      res?.removeHeader?.('x-powered-by')
    } catch {}

    const setIfMissing = (name: string, value: string) => {
      if (!getResponseHeader(event, name)) {
        setResponseHeader(event, name, value)
      }
    }

    setIfMissing('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
    setIfMissing('X-Content-Type-Options', 'nosniff')
    setIfMissing('X-Frame-Options', 'SAMEORIGIN')
    setIfMissing('Referrer-Policy', 'strict-origin-when-cross-origin')
    setIfMissing('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(self)')

    const pathname = getRequestURL(event).pathname || '/'
    const isStaticOrApi =
      pathname.startsWith('/_nuxt/') ||
      pathname.startsWith('/__nuxt') ||
      pathname.startsWith('/api/')
    if (!isStaticOrApi) {
      setIfMissing('Content-Security-Policy-Report-Only', REPORT_ONLY_CSP)
    }
  })
})