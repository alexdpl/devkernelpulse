// server/middleware/funnel-tracker.ts
import { defineEventHandler, getMethod } from 'h3'
import { recordFunnelEventFromEvent, shouldTrackPagePath } from '~~/server/utils/dkpFunnel'

export default defineEventHandler((event) => {
  if (getMethod(event) !== 'GET') return
  const rawPath = String(event.path || event.node?.req?.url || '/')
  if (!shouldTrackPagePath(rawPath)) return

  recordFunnelEventFromEvent(event, {
    eventType: 'page_view',
    path: rawPath
  })
})
