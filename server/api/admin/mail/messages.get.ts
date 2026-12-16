import { defineEventHandler, getQuery, setResponseHeader } from 'h3'
import { MailService } from '~~/server/services/mail.service'
import { requireMailAdmin } from '~~/server/utils/mail-auth'
import type { MailFolder } from '~~/server/utils/sentinel-mail-guard'

const VALID_FOLDERS = new Set(['inbox', 'spam', 'sent', 'archive', 'trash', 'all'])

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store')
  requireMailAdmin(event)

  const q = getQuery(event)
  const rawFolder = String(q.folder || 'inbox').toLowerCase()
  const folder = (VALID_FOLDERS.has(rawFolder) ? rawFolder : 'inbox') as MailFolder | 'all'
  const starred = String(q.starred || '') === 'true'
  const search = typeof q.search === 'string' ? q.search : undefined
  const page = Number(q.page || 1)
  const limit = Number(q.limit || 50)

  const result = await MailService.getMessages({
    folder: starred ? 'all' : folder,
    starred,
    search,
    page,
    limit
  })

  return { success: true, ...result }
})
