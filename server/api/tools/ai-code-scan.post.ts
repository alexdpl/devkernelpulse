// server/api/tools/ai-code-scan.post.ts
import { defineEventHandler, readBody, createError } from 'h3'
import { eq, sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { users, xpTransactions } from '~~/drizzle/schema'
import { extractDkpUserFromEvent } from '~~/server/utils/session'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const { code, userId } = body || {}

  if (!code || typeof code !== 'string') {
    throw createError({ statusCode: 400, statusMessage: 'Codice sorgente mancante.' })
  }

  const sessionUser = extractDkpUserFromEvent(event)
  const targetUserId = Number(sessionUser?.id || userId || 1)
  const issues: Array<{ type: 'danger' | 'warning' | 'info'; title: string; desc: string }> = []
  let secretsFound = 0

  if (/api[_-]?key|secret|password|token|dkp_live_/i.test(code) && /=['"`][a-zA-Z0-9_\-]{8,}['"`]/.test(code)) {
    issues.push({
      type: 'danger',
      title: 'Secret / Credenziale Hardcoded (CWE-798)',
      desc: 'Trovata una chiave o token di accesso nel codice sorgente. Sposta questo valore nelle variabili d\'ambiente (.env).'
    })
    secretsFound++
  }

  if (/eval\(|exec\(|innerHTML\s*=|v-html\s*=/.test(code)) {
    issues.push({
      type: 'danger',
      title: 'Rischio Injection / Esecuzione Arbitraria (CWE-79 / CWE-95)',
      desc: 'Trovata istruzione eval(), exec() o innerHTML/v-html non sanitizzato.'
    })
  }

  if (/SELECT.*FROM.*WHERE.*=/i.test(code) && (/\+/.test(code) || /\$\{/.test(code) && /sql\.raw|unsafe/i.test(code))) {
    issues.push({
      type: 'danger',
      title: 'Possibile SQL Injection (CWE-89)',
      desc: 'Rilevata concatenazione di stringhe in una query SQL. Usa query parametrizzate Pure SQL / Drizzle ORM.'
    })
  }

  if (/console\.log\(/.test(code)) {
    issues.push({
      type: 'info',
      title: 'Residui di Debug (console.log)',
      desc: 'Presenza di log in chiaro nel codice. Rimuovili per non esporre dati sensibili in produzione.'
    })
  }

  const baseScore = Math.max(
    10,
    100 - issues.filter((i) => i.type === 'danger').length * 25 - issues.filter((i) => i.type !== 'danger').length * 10
  )
  let securityLevel: 'A+' | 'B' | 'C' | 'F' = 'A+'
  if (baseScore < 50) securityLevel = 'F'
  else if (baseScore < 75) securityLevel = 'C'
  else if (baseScore < 95) securityLevel = 'B'

  try {
    const db = await getDb()
    if (db) {
      await db
        .update(users)
        .set({ xp: sql`COALESCE(xp, 0) + 30` })
        .where(eq(users.id, targetUserId))

      await db.insert(xpTransactions).values({
        userId: targetUserId,
        action: `AI Code Scan (Score: ${baseScore}/100)`,
        points: 30
      })
    }
  } catch (dbErr) {
    console.warn('[AI-CODE-SCAN GAMIFICATION ERROR]', dbErr)
  }

  return {
    success: true,
    data: {
      score: baseScore,
      securityLevel,
      issues,
      metrics: {
        techDebtHours: issues.length * 1.5,
        secretLeaks: secretsFound,
        performanceScore: Math.min(100, baseScore + 5)
      }
    }
  }
})
