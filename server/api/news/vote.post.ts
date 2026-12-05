export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event).catch(() => ({}))
    const itemId = Number(body?.itemId || body?.id || 0)
    const xpResult = await awardXpToDkpUser(event, 5, 'news_upvote')
    const updatedPoints = await incrementStoryPoints(itemId)

    return {
      success: true,
      xpAwarded: 5,
      updatedPoints,
      ...xpResult
    }
  } catch (err: any) {
    return {
      success: false,
      xpAwarded: 0,
      persisted: false,
      reason: String(err?.message || 'vote_handler_error')
    }
  }
})