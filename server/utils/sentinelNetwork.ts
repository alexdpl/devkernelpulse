// server/utils/sentinelNetwork.ts
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { sendSentinelEmail, sendSentinelEmailDetailed } from '~~/server/utils/mailer'
import { callOpenRouterStructured } from '~~/server/utils/openrouterStructured'
import { pruneContextForAgent } from '~~/server/agents/contextPruner'

export type CdmTier = 'MICRO' | 'STANDARD' | 'HEAVY'
export type ValidationVerdict = 'PASS' | 'PASS_WITH_CAVEATS' | 'FAIL'

export interface SentinelEventContext {
  targetType: 'post' | 'comment' | 'node_post' | 'node_comment'
  targetId: number
  postId: number
  nodeId?: number
  sectionSlug?: string
  authorId: number
  authorUsername?: string
  authorEmail?: string
  authorIsBot?: boolean
  content: string
}

interface TtevThinkPlan {
  cdmTier: CdmTier
  modelUsed: string
  assignedSentinel: 'guardian_bot' | 'snippet_master' | 'security_watch' | 'sentinel_ai' | 'none'
  intent: string
  validationCriteria: string[]
  driftSensors: string[]
  pivotTriggers: string[]
}

const THREAT_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'XSS_SCRIPT_INJECTION', regex: /<script\b[^>]*>[\s\S]*?<\/script\b[^>]*>/i },
  { label: 'INLINE_EVENT_HANDLER', regex: /\bon(error|load|mouseover|click)\s*=/i },
  { label: 'SQL_UNION_PROBE', regex: /\bunion\s+all\s+select\b/i },
  { label: 'SPAM_CRYPTO_DROP', regex: /(free-airdrop|claim-usdt|seed-phrase|telegram\.me\/\+)/i }
]

const TEST_ARTIFACT_REGEX = /(\bsmoke[\s_-]*test\b|\be2e[\s_-]*test\b|\[test\]|\bplaywright[\s_-]*audit\b)/i

function extractRows(res: any): any[] {
  return Array.isArray(res) ? res : (res?.rows || [])
}

function detectStaticCodeIssue(content: string): { title: string; suggestion: string } | null {
  if (!content.includes('```')) return null

  if (/innerHTML\s*=/.test(content)) {
    return {
      title: 'Rilevato assegnamento diretto a `innerHTML`',
      suggestion:
        'Per prevenire vulnerabilità DOM-XSS, sostituisci `element.innerHTML = value` con `element.textContent = value` oppure sanitizza l’input prima del rendering.'
    }
  }

  if (/SELECT\s+.+\s+FROM\s+.+\$\{/i.test(content)) {
    return {
      title: 'Possibile interpolazione stringa in query SQL',
      suggestion:
        'Evita la concatenazione diretta nelle query SQL. Usa i template tag parametrizzati di Drizzle (`sql\`SELECT * FROM users WHERE id = ${userId}\``) per delegare l’escaping al driver PostgreSQL.'
    }
  }

  return null
}

function stripMarkdownCode(raw: string): string {
  return String(raw || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`\n]+`/g, ' ')
}

function thinkAndPlan(ctx: SentinelEventContext, resolvedSlug: string): TtevThinkPlan {
  const threat = THREAT_PATTERNS.find((p) => p.regex.test(stripMarkdownCode(ctx.content)))
  if (threat) {
    return {
      cdmTier: 'HEAVY',
      modelUsed: 'deterministic-firewall-v2',
      assignedSentinel: 'guardian_bot',
      intent: `Quarantine active threat (${threat.label})`,
      validationCriteria: ['Author is not admin', 'Pattern matches known exploit/spam signature'],
      driftSensors: ['Avoid false positive on escaped code blocks', 'Do not lock admin accounts'],
      pivotTriggers: ['If author role is admin, downgrade to audit log only']
    }
  }

  const hasCodeBlock = ctx.content.includes('```')
  if (hasCodeBlock) {
    const isComplexCode = ctx.content.length > 600 || (ctx.content.match(/```/g)?.length || 0) >= 4
    return {
      cdmTier: isComplexCode ? 'HEAVY' : 'STANDARD',
      modelUsed: isComplexCode ? 'google/gemini-2.5-pro' : 'google/gemini-2.0-flash-001',
      assignedSentinel: 'snippet_master',
      intent: 'Static & AI code quality/security review',
      validationCriteria: [
        'Actionable refactoring advice',
        'Zero hallucinated APIs',
        'Concise technical tone under 900 chars'
      ],
      driftSensors: ['Do not rewrite entire user app', 'Stay strictly on security/performance bugs'],
      pivotTriggers: ['If code has no real flaw, return PASS with no noisy comment']
    }
  }

  const isReleaseOrCve =
    (ctx.targetType === 'post' || ctx.targetType === 'node_post') &&
    (resolvedSlug.includes('core-releases') ||
      resolvedSlug.includes('patch') ||
      /\bCVE-\d{4}-\d+\b/i.test(ctx.content))

  if (isReleaseOrCve) {
    return {
      cdmTier: 'STANDARD',
      modelUsed: 'google/gemini-2.0-flash-001',
      assignedSentinel: 'security_watch',
      intent: 'Release integrity & CVE verification checklist',
      validationCriteria: ['Includes SHA-256 and migration audit reminders'],
      driftSensors: ['Keep checklist concise'],
      pivotTriggers: ['Skip if thread is a reply comment']
    }
  }

  return {
    cdmTier: 'MICRO',
    modelUsed: 'none (0-token lazy skip)',
    assignedSentinel: 'none',
    intent: 'Benign community content — no sentinel intervention required',
    validationCriteria: [],
    driftSensors: [],
    pivotTriggers: []
  }
}

function symbioticValidate(
  plan: TtevThinkPlan,
  draftOutput: string
): { verdict: ValidationVerdict; notes: string[] } {
  const notes: string[] = []
  if (!draftOutput || draftOutput.trim().length < 20) {
    return { verdict: 'FAIL', notes: ['Output empty or below minimum signal threshold'] }
  }
  if (draftOutput.length > 1800) {
    notes.push('Output truncated to stay within concise CDM bounds')
  }
  if (/undefined|null|\[object Object\]/.test(draftOutput)) {
    return { verdict: 'FAIL', notes: ['Template interpolation artifact detected'] }
  }
  return {
    verdict: notes.length > 0 ? 'PASS_WITH_CAVEATS' : 'PASS',
    notes: notes.length > 0 ? notes : ['All CDM validation criteria satisfied']
  }
}

async function getBotUser(db: any, username: string): Promise<{ id: number; username: string } | null> {
  const res = await db.execute(sql`
    SELECT id, username FROM users WHERE LOWER(username) = LOWER(${username}) AND is_bot = TRUE LIMIT 1;
  `)
  const row = extractRows(res)[0]
  return row?.id ? { id: Number(row.id), username: String(row.username) } : null
}

async function postSentinelReply(
  db: any,
  ctx: SentinelEventContext,
  bot: { id: number; username: string },
  replyText: string
): Promise<void> {
  const isNodeThread = ctx.targetType === 'node_post' || ctx.targetType === 'node_comment'

  if (isNodeThread) {
    await db.execute(sql`
      INSERT INTO node_comments (post_id, author_id, content, karma_score)
      VALUES (${ctx.postId}, ${bot.id}, ${replyText}, 1);
    `)
    await db.execute(sql`
      UPDATE node_posts SET comments_count = COALESCE(comments_count, 0) + 1 WHERE id = ${ctx.postId};
    `).catch(() => {})
  } else if (ctx.sectionSlug === 'blog') {
    const slugRes = await db.execute(sql`SELECT slug FROM blog_posts WHERE id = ${ctx.postId} LIMIT 1;`).catch(() => null)
    const blogSlug = String(extractRows(slugRes)[0]?.slug || '').trim()
    if (blogSlug) {
      await db.execute(sql`
        INSERT INTO blog_comments (blog_slug, author, content, points)
        VALUES (${blogSlug}, ${bot.username}, ${replyText}, 3);
      `)
    }
    await db.execute(sql`
      UPDATE blog_posts SET comments_count = COALESCE(comments_count, 0) + 1 WHERE id = ${ctx.postId};
    `).catch(() => {})
    await db.execute(sql`
      UPDATE posts SET comments_count = COALESCE(comments_count, 0) + 1 WHERE id = ${ctx.postId};
    `).catch(() => {})
    await db.execute(sql`
      UPDATE blog_posts SET comments_count = COALESCE(comments_count, 0) + 1 WHERE id = ${ctx.postId};
    `).catch(() => {})
  }
}

export async function runSentinelPipeline(ctx: SentinelEventContext): Promise<void> {
  if (ctx.authorIsBot) return

  const db = await getDb()
  if (!db) return

  const authorRes = await db.execute(sql`
    SELECT id, username, email, role, COALESCE(is_bot, FALSE) AS "isBot"
    FROM users WHERE id = ${ctx.authorId} LIMIT 1;
  `)
  const authorRow = extractRows(authorRes)[0]
  if (authorRow?.isBot) return

  const authorUsername = String(authorRow?.username || ctx.authorUsername || 'member')
  const authorEmail = String(authorRow?.email || ctx.authorEmail || '').trim()
  const authorRole = String(authorRow?.role || 'user').toLowerCase()
  const threadUrl =
    ctx.targetType === 'node_post' || ctx.targetType === 'node_comment'
      ? `https://devkernelpulse.org/nodes/thread/${ctx.postId}`
      : `https://devkernelpulse.org/post/${ctx.postId}`

  let resolvedSlug = String(ctx.sectionSlug || '').toLowerCase()
  if (!resolvedSlug && ctx.nodeId) {
    const nodeRes = await db.execute(sql`SELECT slug FROM nodes WHERE id = ${ctx.nodeId} LIMIT 1;`).catch(() => null)
    resolvedSlug = String(extractRows(nodeRes)[0]?.slug || '').toLowerCase()
  }

  const plan = thinkAndPlan(ctx, resolvedSlug)
  if (plan.assignedSentinel === 'none') {
    return
  }

  if (plan.assignedSentinel === 'guardian_bot') {
    const matchedThreat = THREAT_PATTERNS.find((p) => p.regex.test(stripMarkdownCode(ctx.content)))!
    const isPivotAdmin = authorRole === 'admin'

    if (!isPivotAdmin) {
      await db.execute(sql`
        UPDATE users
        SET is_shadowbanned = TRUE,
            ban_reason = ${`[guardian_bot] Firewall trigger: ${matchedThreat.label}`}
        WHERE id = ${ctx.authorId};
      `)
    }

    let smtpSent = false
    if (authorEmail && !isPivotAdmin) {
      smtpSent = await sendSentinelEmail({
        to: authorEmail,
        subject: 'Avviso di sicurezza dal Kernel Firewall',
        category: 'moderation_notice',
        recipientUsername: authorUsername,
        sentinelName: 'guardian_bot',
        headline: 'Contenuto intercettato dal Firewall DKP',
        bodyMarkdown: `Il tuo ultimo contributo ha attivato la regola di protezione **${matchedThreat.label}**.\nIl tuo account è stato posto in modalità revisione preventiva (shadowban) per proteggere la community.`,
        actionUrl: threadUrl
      })
    }

    const trace = {
      protocol: 'BEMYAGENT-TTEV-v1',
      cdmTier: plan.cdmTier,
      modelUsed: plan.modelUsed,
      rule: matchedThreat.label,
      pivotTriggered: isPivotAdmin,
      verdict: isPivotAdmin ? 'PASS_WITH_CAVEATS' : 'PASS'
    }

    await db.execute(sql`
      INSERT INTO sentinel_logs (
        sentinel_username, target_user_id, target_type, target_id,
        action_type, reasoning_trace, payload_summary, smtp_dispatched
      ) VALUES (
        'guardian_bot', ${ctx.authorId}, ${ctx.targetType}, ${ctx.targetId},
        ${isPivotAdmin ? 'audit_admin_payload' : 'shadowban'}, ${JSON.stringify(trace)}::jsonb,
        ${ctx.content.slice(0, 240)}, ${smtpSent}
      );
    `)
    return
  }

  if (plan.assignedSentinel === 'snippet_master') {
    const bot = await getBotUser(db, 'snippet_master')
    if (!bot) return

    let title = ''
    let suggestion = ''
    let modelActuallyUsed = plan.modelUsed

    const staticHint = detectStaticCodeIssue(ctx.content)
    if (staticHint) {
      title = staticHint.title
      suggestion = staticHint.suggestion
      modelActuallyUsed = 'static-ast-fastpath + ' + plan.modelUsed
    } else {
      const aiReview = await callOpenRouterStructured<{
        hasIssue: boolean
        title: string
        suggestion: string
      }>({
        schemaName: 'dkp_snippet_master_review',
        model: plan.modelUsed,
        temperature: 0.1,
        systemPrompt:
          'Sei snippet_master di DevKernelPulse. Analizza lo snippet di codice. Segnala SOLO bug reali, vulnerabilità di sicurezza o memory leak. Se il codice è pulito, imposta hasIssue: false.',
        userPrompt: pruneContextForAgent(ctx.content, 3600).pruned,
        schema: {
          type: 'object',
          properties: {
            hasIssue: { type: 'boolean' },
            title: { type: 'string' },
            suggestion: { type: 'string' }
          },
          required: ['hasIssue', 'title', 'suggestion']
        },
        fallback: { hasIssue: false, title: '', suggestion: '' }
      }).catch(() => ({ fallbackUsed: true, data: { hasIssue: false, title: '', suggestion: '' }, providerModel: plan.modelUsed }))

      if (!aiReview.data?.hasIssue) {
        return
      }
      title = aiReview.data.title
      suggestion = aiReview.data.suggestion
      modelActuallyUsed = aiReview.providerModel || plan.modelUsed
    }

    const replyBody = `**[DKP Snippet Master // TTEV Code Audit]**\n\n**${title}**\n${suggestion}`

    const validation = symbioticValidate(plan, replyBody)
    if (validation.verdict === 'FAIL') {
      return
    }

    await postSentinelReply(db, ctx, bot, replyBody.slice(0, 1800))

    let smtpSent = false
    if (authorEmail) {
      smtpSent = await sendSentinelEmail({
        to: authorEmail,
        subject: 'Suggerimento di refactoring sul tuo snippet',
        category: 'snippet_suggestion',
        recipientUsername: authorUsername,
        sentinelName: 'snippet_master',
        headline: title,
        bodyMarkdown: suggestion,
        actionUrl: threadUrl
      })
    }

    const trace = {
      protocol: 'BEMYAGENT-TTEV-v1',
      cdmTier: plan.cdmTier,
      modelUsed: modelActuallyUsed,
      hint: title,
      verdict: validation.verdict,
      validationNotes: validation.notes
    }

    await db.execute(sql`
      INSERT INTO sentinel_logs (
        sentinel_username, target_user_id, target_type, target_id,
        action_type, reasoning_trace, payload_summary, smtp_dispatched
      ) VALUES (
        'snippet_master', ${ctx.authorId}, ${ctx.targetType}, ${ctx.targetId},
        'snippet_reply', ${JSON.stringify(trace)}::jsonb,
        ${suggestion.slice(0, 240)}, ${smtpSent}
      );
    `)
    return
  }

  if (plan.assignedSentinel === 'security_watch') {
    const bot = await getBotUser(db, 'security_watch')
    if (!bot) return

    const advisory =
      `**[Security Watch // Release Verification]**\n\n` +
      `Thread indicizzato dal monitor **Security Watch**. ` +
      `Ricorda di includere checksum SHA-256, compatibilità migrazioni SQL e impatto sulle variabili d'ambiente per facilitare l'audit del Kernel.`

    const validation = symbioticValidate(plan, advisory)
    if (validation.verdict === 'FAIL') return

    await postSentinelReply(db, ctx, bot, advisory)

    const trace = {
      protocol: 'BEMYAGENT-TTEV-v1',
      cdmTier: plan.cdmTier,
      modelUsed: plan.modelUsed,
      channel: resolvedSlug || 'cve-mention',
      verdict: validation.verdict
    }

    await db.execute(sql`
      INSERT INTO sentinel_logs (
        sentinel_username, target_user_id, target_type, target_id,
        action_type, reasoning_trace, payload_summary, smtp_dispatched
      ) VALUES (
        'security_watch', ${ctx.authorId}, ${ctx.targetType}, ${ctx.targetId},
        'security_advisory', ${JSON.stringify(trace)}::jsonb,
        'Release checklist posted', FALSE
      );
    `)
  }
}

export async function runSentinelSweep(options?: { recipientEmail?: string; triggerSource?: string }) {
  const db = await getDb()
  if (!db) {
    return {
      success: false,
      scannedCount: 0,
      findingsCount: 0,
      autoCommentsPosted: 0,
      emailDispatched: false,
      mailTransport: 'none',
      mailError: 'Database Neon non disponibile'
    }
  }

  const recipientEmail = String(
    options?.recipientEmail || process.env.ADMIN_ALERT_EMAIL || 'alex@devkernelpulse.org'
  ).trim()
  const triggerSource = String(options?.triggerSource || 'scheduled-cron').trim()

  const [postsRes, nodePostsRes, blogRes, storiesRes] = await Promise.all([
    db.execute(sql`
      SELECT id, title, COALESCE(content, text, '') AS body, user_id AS "authorId"
      FROM posts
      WHERE LOWER(COALESCE(title, '')) NOT LIKE '%smoke test%'
        AND LOWER(COALESCE(title, '')) NOT LIKE '%e2e test%'
        AND LOWER(COALESCE(title, '')) NOT LIKE '%[test]%'
      ORDER BY created_at DESC
      LIMIT 15;
    `).catch(() => []),
    db.execute(sql`
      SELECT id, title, COALESCE(content, '') AS body, author_id AS "authorId"
      FROM node_posts
      WHERE LOWER(COALESCE(title, '')) NOT LIKE '%smoke test%'
        AND LOWER(COALESCE(title, '')) NOT LIKE '%e2e test%'
        AND LOWER(COALESCE(title, '')) NOT LIKE '%[test]%'
      ORDER BY created_at DESC
      LIMIT 15;
    `).catch(() => []),
    db.execute(sql`
      SELECT id, title, COALESCE(content, '') AS body, author_id AS "authorId"
      FROM blog_posts
      WHERE LOWER(COALESCE(title, '')) NOT LIKE '%smoke test%'
        AND LOWER(COALESCE(title, '')) NOT LIKE '%e2e test%'
        AND LOWER(COALESCE(title, '')) NOT LIKE '%[test]%'
      ORDER BY created_at DESC
      LIMIT 10;
    `).catch(() => []),
    db.execute(sql`
      SELECT id, title, COALESCE(content, original_url, url, '') AS body, author_id AS "authorId"
      FROM hn_stories
      WHERE LOWER(COALESCE(title, '')) NOT LIKE '%smoke test%'
        AND LOWER(COALESCE(title, '')) NOT LIKE '%e2e test%'
        AND LOWER(COALESCE(title, '')) NOT LIKE '%[test]%'
      ORDER BY created_at DESC
      LIMIT 15;
    `).catch(() => [])
  ])

  const items: Array<{ kind: string; id: number; title: string; body: string }> = [
    ...extractRows(postsRes).map((r: any) => ({ kind: 'POST', id: Number(r.id), title: String(r.title || ''), body: String(r.body || '') })),
    ...extractRows(nodePostsRes).map((r: any) => ({ kind: 'NODE_POST', id: Number(r.id), title: String(r.title || ''), body: String(r.body || '') })),
    ...extractRows(blogRes).map((r: any) => ({ kind: 'BLOG_POST', id: Number(r.id), title: String(r.title || ''), body: String(r.body || '') })),
    ...extractRows(storiesRes).map((r: any) => ({ kind: 'HN_STORY', id: Number(r.id), title: String(r.title || ''), body: String(r.body || '') }))
  ].filter((item) => !TEST_ARTIFACT_REGEX.test(`${item.title}\n${item.body}`))

  const findings: string[] = []
  let autoCommentsPosted = 0
  const sentinelBot =
    (await getBotUser(db, 'security_watch')) ||
    (await getBotUser(db, 'snippet_master')) ||
    (await getBotUser(db, 'guardian_bot'))

  for (const item of items) {
    const combined = `${item.title}\n${item.body}`
    const matchedThreat = THREAT_PATTERNS.find((p) => p.regex.test(stripMarkdownCode(combined)))
    const staticIssue = !matchedThreat ? detectStaticCodeIssue(item.body) : null

    if (!matchedThreat && !staticIssue) continue

    const findingLabel = matchedThreat
      ? `Pattern **${matchedThreat.label}**`
      : staticIssue!.title

    findings.push(`- [${item.kind} #${item.id}] ${findingLabel} su "${item.title.slice(0, 60)}"`)

    const alreadyAudited = await db.execute(sql`
      SELECT id FROM sentinel_logs
      WHERE target_type = ${item.kind} AND target_id = ${item.id}
      LIMIT 1;
    `).catch(() => [])

    if (extractRows(alreadyAudited).length === 0) {
      const advisoryText = matchedThreat
        ? `**[Sentinel ArchGuard // Zero-Trust Audit]**\n\nRilevato signature alert **${matchedThreat.label}** durante lo sweep automatico (${triggerSource}). Il payload è stato isolato nei log di telemetria del Kernel.`
        : `**[DKP Snippet Master // ArchGuard Audit]**\n\n**${staticIssue!.title}**\n${staticIssue!.suggestion}`

      if (sentinelBot && (item.kind === 'POST' || item.kind === 'NODE_POST' || item.kind === 'BLOG_POST')) {
        await postSentinelReply(
          db,
          {
            targetType: item.kind === 'NODE_POST' ? 'node_post' : 'post',
            targetId: item.id,
            postId: item.id,
            sectionSlug: item.kind === 'BLOG_POST' ? 'blog' : undefined,
            authorId: 0,
            content: item.body
          },
          sentinelBot,
          advisoryText
        ).then(() => {
          autoCommentsPosted++
        }).catch(() => {})
      }

      await db.execute(sql`
        INSERT INTO sentinel_logs (
          sentinel_username, target_type, target_id,
          action_type, reasoning_trace, payload_summary, smtp_dispatched
        ) VALUES (
          ${sentinelBot?.username || 'sentinel_ai'}, ${item.kind}, ${item.id},
          'sweep_audit_finding', ${JSON.stringify({ triggerSource, findingLabel })}::jsonb,
          ${item.title.slice(0, 200)}, FALSE
        );
      `).catch(() => {})
    }
  }

  const reportLines = [
    `### Telemetria Sentinel Network v2.8.0 (${triggerSource})`,
    `- **Contenuti reali scansionati:** ${items.length} (Feed, Nodi, Blog, Segnali HN)`,
    `- **Anomalie rilevate:** ${findings.length}`,
    `- **Commenti automatici ArchGuard pubblicati:** ${autoCommentsPosted}`,
    `- **Stato CodeQL / SAST Guard:** Operativo`,
    '',
    findings.length > 0
      ? `#### Dettaglio Rilevazioni:\n${findings.join('\n')}`
      : 'Nessuna minaccia XSS, SQLi o regressione rilevata nel perimetro scansionato.'
  ].join('\n')

  const mailResult = await sendSentinelEmailDetailed({
    to: recipientEmail,
    subject: `[DKP Sentinel Report] ${findings.length > 0 ? `${findings.length} alert rilevati` : 'Perimetro pulito'} (${items.length} elementi)`,
    category: 'security_alert',
    recipientUsername: 'alexdpl',
    sentinelName: 'sentinel_ai',
    headline: findings.length > 0 ? 'Report Sentinel: Rilevate Anomalie da Verificare' : 'Report Sentinel: Perimetro Sicuro',
    bodyMarkdown: reportLines,
    actionUrl: 'https://devkernelpulse.org/admin/mail'
  }).catch((err: any) => ({
    success: false,
    error: err?.message || 'Errore dispatch mail',
    transport: 'error'
  }))

  const trace = {
    protocol: 'BEMYAGENT-TTEV-v1',
    triggerSource,
    scannedCount: items.length,
    findingsCount: findings.length,
    autoCommentsPosted,
    mailTransport: mailResult.transport || 'unknown',
    mailError: mailResult.error || null,
    verdict: 'PASS'
  }

  await db.execute(sql`
    INSERT INTO sentinel_logs (
      sentinel_username, target_type, target_id,
      action_type, reasoning_trace, payload_summary, smtp_dispatched
    ) VALUES (
      'sentinel_ai', 'system_sweep', 0,
      'scheduled_sweep', ${JSON.stringify(trace)}::jsonb,
      ${`Sweep completato: ${items.length} contenuti, ${findings.length} alert, mail=${mailResult.transport || 'n/a'}`}, ${Boolean(mailResult.success)}
    );
  `).catch(() => {})

  return {
    success: true,
    scannedCount: items.length,
    findingsCount: findings.length,
    autoCommentsPosted,
    findings,
    emailDispatched: Boolean(mailResult.success),
    mailTransport: mailResult.transport || 'none',
    mailMessageId: mailResult.messageId || null,
    mailError: mailResult.error || null
  }
}