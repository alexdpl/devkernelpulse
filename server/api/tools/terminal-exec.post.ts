// server/api/tools/terminal-exec.post.ts
import { eq, sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { users, xpTransactions } from '~~/drizzle/schema'
import { extractDkpUserFromEvent } from '~~/server/utils/session'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const { command, userId } = body || {}
  const sessionUser = extractDkpUserFromEvent(event)
  const targetUserId = Number(sessionUser?.id || userId || 1)

  if (!command) {
    return { success: false, output: '', error: 'Comando vuoto.', isError: true }
  }

  const cmd = String(command).trim().toLowerCase()
  let output = ''
  let earnedXp = 0
  let isError = false

  try {
    const db = await getDb()

    if (cmd === 'help' || cmd === 'dkp help') {
      output = `DKP Terminal v2.7.0-PURE-SQL-NEXT - Comandi Supportati:
  dkp info       - Mostra dettagli architetturali del kernel
  dkp ping       - Verifica latenza API Gateway e Neon DB
  dkp stats      - Visualizza livello e XP totali del profilo
  whoami         - Mostra l'identita' corrente nella sessione
  clear          - Pulisce la console

Suggerimento: prova "dkp hack" per sbloccare +50 XP bonus.`
    } else if (cmd === 'dkp info') {
      output = `DevKernelPulse (DKP) OS v2.7.0-PURE-SQL-NEXT
- Engine: Nuxt 4 Nitro Serverless
- Database: PostgreSQL (Neon Pure SQL)
- Security: Sentinel SAST + Proof-of-Code SHA-256 Vault
- Gamification: Active`
    } else if (cmd === 'whoami') {
      output = `@${sessionUser?.username || 'developer'} (uid=${targetUserId}, role=${sessionUser?.role || 'USER'})`
    } else if (cmd === 'dkp ping' || cmd === 'dkp health') {
      const start = performance.now()
      if (db) await db.execute(sql`SELECT 1`)
      const latenza = Math.round(performance.now() - start)
      output = `PONG
- API Gateway: ONLINE
- Neon Pure SQL Latency: ${latenza}ms`
    } else if (cmd === 'dkp stats') {
      let currentXp = 0
      if (db) {
        const userRecord = await db.select({ xp: users.xp }).from(users).where(eq(users.id, targetUserId)).limit(1)
        currentXp = userRecord[0]?.xp || 0
      }
      output = `Statistiche Profilo:
- Utente ID: ${targetUserId}
- Total XP: ${currentXp} XP`
    } else if (cmd === 'dkp hack') {
      output = `SYSTEM OVERRIDE SUCCESSFUL!
Hai sbloccato il comando segreto. Ti sono stati accreditati +50 XP bonus.`
      earnedXp = 50
    } else {
      output = `bash: ${cmd}: command not found
Digita "help" per la lista dei comandi.`
      isError = true
    }

    if (!isError && db) {
      const finalXp = earnedXp > 0 ? earnedXp : 5
      await db.update(users).set({ xp: sql`COALESCE(xp, 0) + ${finalXp}` }).where(eq(users.id, targetUserId))
      await db.insert(xpTransactions).values({
        userId: targetUserId,
        action: `Terminal Command: ${cmd.substring(0, 20)}`,
        points: finalXp
      })
    }

    return {
      success: true,
      output,
      isError
    }
  } catch (err: any) {
    console.error('[TERMINAL ERR]', err)
    return { success: false, output: 'Errore interno del server durante esecuzione comando.', isError: true }
  }
})
