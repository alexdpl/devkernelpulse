import { defineEventHandler, getHeader, createError, setResponseHeader } from 'h3'

export default defineEventHandler(async (event) => {
  if (!event.path.startsWith('/api/admin')) return

  setResponseHeader(event, 'X-DKP-Version', 'v2.7.0-PURE-SQL-NEXT')

  const config = useRuntimeConfig(event)
  const expectedSecret = (config.adminSecret || process.env.NUXT_ADMIN_SECRET || '').trim()
  const providedSecret = (getHeader(event, 'x-admin-secret') || '').trim()

  const isAutomatedRoute =
    event.path.startsWith('/api/admin/cron/') ||
    event.path === '/api/admin/crawler/run'

  if (isAutomatedRoute) {
    const allowed = await verifyAdminOrCronAuth(event)
    if (!allowed) {
      throw createError({ statusCode: 401, statusMessage: 'Unauthorized Cron/Admin Execution' })
    }
    return
  }

  const sessionUser = await extractDkpUserFromEvent(event)
  if (sessionUser && sessionUser.role?.toLowerCase() === 'admin') {
    event.context.adminUser = sessionUser
    return
  }

  if (expectedSecret.length >= 32 && providedSecret === expectedSecret) {
    event.context.adminUser = { id: 'system', role: 'admin', system: true }
    return
  }

  throw createError({ statusCode: 403, statusMessage: 'Forbidden: Admin privileges required' })
})