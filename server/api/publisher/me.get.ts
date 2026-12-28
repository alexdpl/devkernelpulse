// server/api/publisher/me.get.ts
import { defineEventHandler } from 'h3'
import { requirePublisherAuth } from '~~/server/utils/publisherAuth'

export default defineEventHandler(async (event) => {
  const { ctx } = await requirePublisherAuth(event)
  return {
    success: true,
    publisher: {
      userId: ctx.userId,
      username: ctx.username,
      role: ctx.role,
      label: ctx.label,
      scopes: ctx.scopes,
      dailyQuota: {
        limit: ctx.dailyLimit,
        usedTodayUtc: ctx.usedToday,
        remainingTodayUtc: Math.max(0, ctx.dailyLimit - ctx.usedToday)
      }
    }
  }
})