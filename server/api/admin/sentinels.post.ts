// server/api/admin/sentinels.post.ts
import { defineEventHandler, readBody, createError } from 'h3'
import { sql } from 'drizzle-orm'
import { isServerSuperAdmin } from '~~/server/utils/rbac'
import { getDb } from '~~/server/utils/db'
import { sendSentinelEmail } from '~~/server/utils/mailer'
import { runSentinelSweep } from '~~/server/utils/sentinelNetwork'
import { executeRufloSentinelSwarm, type RufloSwarmTask } from '~~/server/utils/rufloSentinelOrchestrator'

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

export default defineEventHandler(async (event) => {
  const user = event.context.adminUser || event.context.user
  const roleUpper = String(user?.role || '').trim().toUpperCase()
  const isKernelAdmin = Boolean(
    user && (user.system === true || isServerSuperAdmin(user) || ['SUPER_ADMIN', 'KERNEL_ADMIN'].includes(roleUpper))
  )
  if (!isKernelAdmin) {
    throw createError({ statusCode: 403, statusMessage: 'Accesso riservato al Kernel Admin.' })
  }

  const body = (await readBody(event).catch(() => ({}))) || {}
  const db = await getDb()
  if (!db) throw createError({ statusCode: 500, statusMessage: 'Database non disponibile.' })

  if (body.action === 'unban' && body.userId) {
    await db.execute(sql`
      UPDATE users
      SET is_shadowbanned = FALSE, ban_reason = NULL, banned_until = NULL
      WHERE id = ${Number(body.userId)};
    `)
    return { success: true, message: 'Shadowban revocato.' }
  }

  if (body.action === 'test_smtp') {
    const sent = await sendSentinelEmail({
      to: String(body.to || user.email || 'alex@devkernelpulse.org'),
      subject: 'Test Telemetria SMTP DKP Sentinel Network',
      category: 'security_alert',
      recipientUsername: user.username || 'admin',
      sentinelName: 'sentinel_ai',
      headline: 'Canale SMTP Operativo',
      bodyMarkdown: 'Connessione SMTP verificata dal Kernel Control Plane.',
      actionUrl: 'https://devkernelpulse.org'
    })
    return { success: sent, message: sent ? 'Email inviata con successo.' : 'Invio SMTP fallito: controlla le variabili SMTP_*.' }
  }

  if (body.action === 'run_sweep') {
    const result = await runSentinelSweep({
      recipientEmail: String(body.to || user.email || 'alex@devkernelpulse.org'),
      triggerSource: 'admin-manual-sweep'
    })
    return {
      ...result,
      message: `Scan completato (${result.scannedCount} contenuti, ${result.findingsCount} alert). Report inviato nella casella di posta.`
    }
  }

  if (body.action === 'ruflo_swarm' || body.action === 'ruflo_live_audit') {
    let targetType: RufloSwarmTask['targetType'] = ['thread', 'blog', 'api_endpoint', 'repository'].includes(body.targetType)
      ? body.targetType
      : 'repository'
    let targetId = String(body.targetId || `swarm-${Date.now()}`).trim()
    let payload = String(body.payload || '').trim()
    let auditedTitle = 'Sandbox Payload'

    if (body.action === 'ruflo_live_audit') {
      const source = body.liveSource === 'blog' ? 'blog' : 'thread'
      if (source === 'blog') {
        const res = await db.execute(sql`
          SELECT id, slug, title, content FROM blog_posts ORDER BY created_at DESC LIMIT 1;
        `).catch(() => null)
        const row = extractRows(res)[0]
        if (!row) {
          throw createError({ statusCode: 404, statusMessage: 'Nessun articolo blog trovato su NeonDB.' })
        }
        targetType = 'blog'
        targetId = String(row.slug || row.id)
        auditedTitle = String(row.title || targetId)
        payload = `${row.title || ''}\n\n${row.content || ''}`
      } else {
        const res = await db.execute(sql`
          SELECT id, title, content FROM node_posts ORDER BY created_at DESC LIMIT 1;
        `).catch(() => null)
        const row = extractRows(res)[0]
        if (!row) {
          throw createError({ statusCode: 404, statusMessage: 'Nessun thread forum trovato su NeonDB.' })
        }
        targetType = 'thread'
        targetId = String(row.id)
        auditedTitle = String(row.title || `Thread #${row.id}`)
        payload = `${row.title || ''}\n\n${row.content || ''}`
      }
    }

    if (!payload) {
      throw createError({ statusCode: 400, statusMessage: 'Inserisci un payload da sottoporre allo Swarm Ruflo.' })
    }

    const taskId = `ruflo-${Date.now().toString(36)}`
    const report = await executeRufloSentinelSwarm({
      taskId,
      targetType,
      targetId,
      payload,
      dkpLiveApiKey: body.dkpLiveApiKey ? String(body.dkpLiveApiKey).trim() : undefined
    })

    const summaryText = `[${report.orchestrator}] Target=${targetType}:${targetId} | Consensus=${report.consensusPassed ? 'PASS' : 'CRITICAL_BLOCK'} | Duration=${report.totalDurationMs}ms`
    const reasoningTrace = report.findings
      .map((f) => `${f.agent}(${f.severity}): ${f.summary}`)
      .join(' || ')

    await db.execute(sql`
      INSERT INTO sentinel_logs (
        sentinel_username,
        target_user_id,
        target_type,
        target_id,
        action_type,
        reasoning_trace,
        payload_summary,
        smtp_dispatched,
        created_at
      )
      VALUES (
        'ruflo_orchestrator',
        ${Number(user.id) || null},
        ${targetType},
        ${Number(targetId) || 0},
        ${report.consensusPassed ? 'RUFLO_CONSENSUS_PASS' : 'RUFLO_CONSENSUS_ALERT'},
        ${JSON.stringify({ protocol: 'RUFLO-SWARM-v1', summary: reasoningTrace, findings: report.findings })}::jsonb,
        ${summaryText},
        FALSE,
        NOW()
      );
    `).catch(() => null)

    return {
      success: true,
      auditedTitle,
      report,
      message: report.consensusPassed
        ? `Ruflo Swarm (${taskId}) completato in ${report.totalDurationMs}ms: consenso 3/3 PASSED.`
        : `Ruflo Swarm (${taskId}) completato in ${report.totalDurationMs}ms: rilevata criticita bloccante!`
    }
  }

  throw createError({ statusCode: 400, statusMessage: 'Azione non supportata.' })
})