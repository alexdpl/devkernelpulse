import { defineEventHandler, readBody, createError, setResponseHeader } from 'h3'
import { sql } from 'drizzle-orm'
import { queryRows } from '~~/server/utils/pureSql'

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'X-DKP-Version', 'v2.8.0-PURE-SQL-NEXT')

  const { type, id } = await readBody<{ type?: string; id?: string | number }>(event)
  if (!type || !id) {
    throw createError({ statusCode: 400, statusMessage: 'Missing type or id' })
  }

  let deleted: unknown[] = []

  switch (type) {
    case 'post':
      deleted = await queryRows(sql`DELETE FROM node_posts WHERE id = ${id} RETURNING id`)
      break
    case 'node':
      deleted = await queryRows(sql`DELETE FROM nodes WHERE id = ${id} RETURNING id`)
      break
    case 'blog':
      deleted = await queryRows(sql`DELETE FROM dkp_blog_posts WHERE id = ${id} RETURNING id`)
      break
    case 'ad':
      deleted = await queryRows(sql`DELETE FROM dkp_ads_campaigns WHERE id = ${id} RETURNING id`)
      break
    case 'bounty': {
      const numId = Number(id)
      if (!Number.isSafeInteger(numId) || numId <= 0) {
        throw createError({ statusCode: 400, statusMessage: 'Invalid bounty id' })
      }
      deleted = await queryRows(sql`DELETE FROM dkp_bounties WHERE id = ${numId} RETURNING id`)
      break
    }
    default:
      throw createError({ statusCode: 400, statusMessage: `Unsupported entity type: ${type}` })
  }

  return { ok: true, version: 'v2.8.0-PURE-SQL-NEXT', deletedCount: deleted.length }
})