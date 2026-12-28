// server/middleware/jobs-pagination-redirect.ts
import { defineEventHandler, getMethod, getRequestURL, sendRedirect } from 'h3'

export default defineEventHandler((event) => {
  const method = getMethod(event)
  if (method !== 'GET' && method !== 'HEAD') return

  const url = getRequestURL(event)
  const match = url.pathname.match(/^\/jobs\/(\d+)\/?$/)
  if (!match) return

  const pageNum = Number(match[1])
  if (!Number.isSafeInteger(pageNum) || pageNum < 1) return

  const params = new URLSearchParams(url.searchParams)
  if (pageNum === 1) {
    params.delete('page')
  } else {
    params.set('page', String(pageNum))
  }
  const qs = params.toString()
  return sendRedirect(event, qs ? `/jobs?${qs}` : '/jobs', 301)
})