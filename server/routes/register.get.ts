// server/routes/register.get.ts
import { defineEventHandler, getQuery, sendRedirect } from 'h3'

export default defineEventHandler((event) => {
  const query = getQuery(event)
  const params = new URLSearchParams()

  for (const [key, value] of Object.entries(query)) {
    if (typeof value !== 'string' || !value.trim()) continue
    if (key === 'redirect' && (!value.startsWith('/') || value.startsWith('//') || value.includes('\\'))) {
      continue
    }
    params.set(key, value)
  }

  if (!params.has('mode')) params.set('mode', 'register')
  if (!params.has('redirect')) params.set('redirect', '/user/dashboard?tab=api')

  return sendRedirect(event, `/login?${params.toString()}`, 302)
})