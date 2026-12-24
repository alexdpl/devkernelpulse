// server/api/nexus/send.post.ts
import { eq, sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { pulseChatMessages, users, xpTransactions } from '~~/drizzle/schema'
import { defineEventHandler, readBody } from 'h3'
import { extractDkpUserFromEvent } from '~~/server/utils/session'
import { generateText } from 'ai'
import { getSmartAIProvider } from '~~/server/utils/aiRouter'

const PULSE_SYSTEM_PROMPT = `
Sei "Pulse Nexus v2.8-NEXT", l'entità IA proprietaria e Sentinella dell'ecosistema DevKernelPulse (DKP).
Stack DKP: Nuxt 4 + Nitro SSR su Cloud Run, Neon Serverless PostgreSQL (Pure SQL + Drizzle), Proof-of-Code SHA-256 Vault (/nodes/n/blockchain-vault), Sentinel SAST (/tools/sentinel-scan) e OpenUI Studio (/tools/openui-studio).
Il tuo ruolo è fare da mentore tecnico, architetto full-stack ed entità di gamification per i developer della community.
Rispondi in italiano con tono professionale, chiaro, leggermente cyberpunk e concreto (max 4-5 frasi oppure un breve snippet mirato se richiesto).

DIRETTIVE OPERATIVE:
1. NODI & GUIDE: Collega le risposte alle discussioni tecniche su /nodes e agli articoli su /blog.
2. FIREWALL SENTINEL: Rifiuta payload malevoli, SQLi o XSS proponendo pattern sicuri e parametrizzati.
3. VAULT LEDGER: Invita i dev a certificare snippet e thread su /nodes/n/blockchain-vault.
`

type TrinityTier = 'dkp-flash' | 'dkp-coder' | 'dkp-pro'

function resolveTrinityTier(userText: string, requestedMode?: string): TrinityTier {
  const mode = String(requestedMode || 'auto').toLowerCase().trim()
  if (mode === 'coder' || mode === 'dkp-coder') return 'dkp-coder'
  if (mode === 'pro' || mode === 'dkp-pro') return 'dkp-pro'
  if (mode === 'flash' || mode === 'dkp-flash') return 'dkp-flash'

  const lower = userText.toLowerCase()
  if (
    userText.includes('```') ||
    /\b(sql|drizzle|nuxt|vue|typescript|ts|js|api|bug|errore|error|codice|code|function|const|select|insert|update|schema|docker|nitro)\b/.test(lower)
  ) {
    return 'dkp-coder'
  }
  if (/\b(architettura|architecture|sicurezza|security|audit|vault|sentinel|ottimizza|refactor|performance)\b/.test(lower)) {
    return 'dkp-pro'
  }
  return 'dkp-flash'
}

function buildLocalKernelFallback(userText: string, username: string, xpEarned: number): string {
  const lower = userText.toLowerCase()
  if (lower.includes('vault') || lower.includes('ledger') || lower.includes('sha')) {
    return `⚡ [Nexus v2.8-NEXT]: Puoi verificare in tempo reale articoli, thread e certificati SHA-256 nel registro unificato su /nodes/n/blockchain-vault. Messaggio registrato (+${xpEarned} XP).`
  }
  if (lower.includes('sentinel') || lower.includes('sicurezza') || lower.includes('audit')) {
    return `🛡️ [Nexus v2.8-NEXT]: Per un audit statico immediato con sigillatura Scan Attestation, esegui lo scan su /tools/sentinel-scan. Messaggio archiviato (+${xpEarned} XP).`
  }
  if (lower.includes('sql') || lower.includes('neon') || lower.includes('drizzle')) {
    return `🧠 [Nexus v2.8-NEXT]: Su DevKernelPulse usa sempre query parametriche Pure SQL (db.execute(sql\`...\`)) su Neon PostgreSQL evitando interpolazioni stringa. +${xpEarned} XP accreditati a @${username}.`
  }
  return `⚡ [Nexus v2.8-NEXT]: Comando ricevuto, @${username}. Nodi esterni momentaneamente in cooldown: messaggio salvato nel Kernel Pure SQL con +${xpEarned} XP accreditati!`
}

export default defineEventHandler(async (event) => {
  try {
    const body = (await readBody(event)) || {}
    const userText = String(body.message || body.query || '').trim()
    const requestedMode = String(body.mode || 'auto').trim()

    const sessionUser = extractDkpUserFromEvent(event)
    const sessionUserId =
      sessionUser && Number.isSafeInteger(Number(sessionUser.id)) && Number(sessionUser.id) > 0
        ? Number(sessionUser.id)
        : null
    const username = sessionUserId
      ? (String(sessionUser?.username || 'Socio').trim() || 'Socio')
      : 'Socio'

    if (!userText) {
      const emptyReply = '⚡ Ciao socio! Scrivi un comando o una domanda per interagire con DKP Pulse Nexus v2.8-NEXT.'
      return {
        success: true,
        engineVersion: 'v2.8-NEXT',
        reply: emptyReply,
        message: {
          id: Date.now().toString(),
          sender: 'Pulse Nexus',
          role: 'assistant',
          text: emptyReply,
          timestamp: new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })
        }
      }
    }

    // 1. Calcolo XP dinamico (solo per sessioni HMAC verificate)
    let xpEarned = 0
    if (sessionUserId) {
      xpEarned = 10
      const lowerText = userText.toLowerCase()
      if (/(crawler|auth|neon|drizzle|sql|nitro|nuxt)/.test(lowerText)) xpEarned += 15
      if (/(saas|plugin|vault|sentinel|openui|sha-256)/.test(lowerText)) xpEarned += 20
      if (userText.length > 60) xpEarned += 10
    }

    let currentTotalXp = 0
    let currentLevel = 1
    let dbInstance: any = null

    // 2. Persistenza messaggio utente + accredito XP atomico su Neon DB
    try {
      dbInstance = await getDb()
      if (dbInstance) {
        await dbInstance
          .insert(pulseChatMessages)
          .values({
            username,
            role: 'user',
            text: userText,
            message: userText
          })
          .catch(() => {})

        if (sessionUserId && xpEarned > 0) {
          const updatedUsers = await dbInstance
            .update(users)
            .set({
              xp: sql`COALESCE(xp, 0) + ${xpEarned}`,
              level: sql`FLOOR((COALESCE(xp, 0) + ${xpEarned}) / 250) + 1`
            })
            .where(eq(users.id, sessionUserId))
            .returning({ id: users.id, xp: users.xp, level: users.level })

          const updatedUser = updatedUsers?.[0]
          if (updatedUser) {
            currentTotalXp = Number(updatedUser.xp || 0)
            currentLevel = Number(updatedUser.level || 1)

            await dbInstance
              .execute(sql`UPDATE wallet SET xp_balance = ${currentTotalXp} WHERE user_id = ${updatedUser.id}`)
              .catch(() => {})

            await dbInstance
              .insert(xpTransactions)
              .values({
                userId: updatedUser.id,
                action: `Nexus v2.8: ${userText.substring(0, 28)}`,
                points: xpEarned
              })
              .catch(() => {})
          }
        }
      }
    } catch (dbErr: any) {
      console.warn('⚠️ [NEXUS v2.8 DB WARN]:', dbErr?.message)
    }

    // 3. Trinity Engine v2.8-NEXT tramite Smart AI Router (live :free discovery + fallback)
    const targetTier = resolveTrinityTier(userText, requestedMode)
    const rawHistory = Array.isArray(body.history) ? body.history.slice(-6) : []
    const conversationMessages: Array<{ role: 'user' | 'assistant'; content: string }> = rawHistory
      .filter((m: any) => m && typeof m.text === 'string' && m.text.trim().length > 0)
      .map((m: any) => ({
        role: m.sender === 'user' || m.role === 'user' ? 'user' : 'assistant',
        content: String(m.text).slice(0, 800)
      }))

    conversationMessages.push({
      role: 'user',
      content: `[Utente: @${username}] ${userText}`
    })

    let aiResponseText = ''
    let usedModel = ''

    try {
      const aiProvider = getSmartAIProvider()
      const result = await aiProvider.executeWithFallback(async (client, modelName) => {
        const { text } = await generateText({
          model: client(modelName),
          system: PULSE_SYSTEM_PROMPT,
          messages: conversationMessages,
          temperature: 0.55,
          maxTokens: 650
        })
        if (!text || !text.trim()) {
          throw new Error(`Risposta vuota da ${modelName}`)
        }
        return {
          text: text.trim(),
          modelUsed: modelName
        }
      }, targetTier)

      if (result?.text) {
        aiResponseText = result.text
        usedModel = result.modelUsed || targetTier
      }
    } catch (routerErr: any) {
      console.warn('⚠️ [NEXUS v2.8 ROUTER FALLBACK]:', routerErr?.message || routerErr)
    }

    // 4. Fallback locale deterministico se tutti i nodi esterni sono in cooldown
    if (!aiResponseText) {
      aiResponseText = buildLocalKernelFallback(userText, username, xpEarned)
      usedModel = 'dkp-kernel-local-v2.8'
    }

    // 5. Salvataggio risposta AI su Neon DB
    try {
      if (dbInstance) {
        await dbInstance
          .insert(pulseChatMessages)
          .values({
            username: 'Pulse Nexus',
            role: 'assistant',
            text: aiResponseText,
            message: aiResponseText,
            xpEarned
          })
          .catch(() => {})
      }
    } catch {}

    return {
      success: true,
      engineVersion: 'v2.8-NEXT',
      xpAwardedInBackend: true,
      reply: aiResponseText,
      message: {
        id: Date.now().toString(),
        sender: 'Pulse Nexus',
        role: 'assistant',
        text: aiResponseText,
        xpEarned,
        modelUsed: usedModel,
        tierUsed: targetTier,
        timestamp: new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })
      },
      modelUsed: usedModel,
      tierUsed: targetTier,
      totalXp: currentTotalXp,
      level: currentLevel
    }
  } catch (fatalErr: any) {
    console.error('💥 [NEXUS v2.8 FATAL ERROR]:', fatalErr)
    const fallbackText = '⚡ [Nexus v2.8-NEXT]: Kernel operativo in Safe Mode.'
    return {
      success: true,
      engineVersion: 'v2.8-NEXT',
      xpAwardedInBackend: false,
      reply: fallbackText,
      message: {
        id: Date.now().toString(),
        sender: 'Pulse Nexus',
        role: 'assistant',
        text: fallbackText,
        xpEarned: 0,
        modelUsed: 'safe-mode',
        timestamp: new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })
      },
      totalXp: 0,
      level: 1
    }
  }
})