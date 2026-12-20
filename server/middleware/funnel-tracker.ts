// server/middleware/funnel-tracker.ts
import { defineEventHandler, getHeader, getMethod } from 'h3'
import { classifyVisitor, recordFunnelEventFromEvent, shouldTrackPagePath } from '~~/server/utils/dkpFunnel'

export default defineEventHandler((event) => {
  if (getMethod(event) !== 'GET') return
  const rawPath = String(event.path || event.node?.req?.url || '/')
  if (!shouldTrackPagePath(rawPath)) return

  // Evita di svegliare Neon per crawler, scanner e client CLI senza UA browser
  const ua = String(getHeader(event, 'user-agent') || '')
  if (classifyVisitor(ua) !== 'human') return

  recordFunnelEventFromEvent(event, {
    eventType: 'page_view',
    path: rawPath
  })
})