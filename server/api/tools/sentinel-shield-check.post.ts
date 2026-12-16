// server/api/tools/sentinel-shield-check.post.ts
import { defineEventHandler, readBody, createError } from 'h3'
import { inspectPayloadWithSentinelShield } from '~~/server/utils/sentinelPromptShield'

export default defineEventHandler(async (event) => {
  const body = (await readBody(event).catch(() => ({}))) || {}
  const payload = String(body.prompt || body.input || body.code || '').trim()

  if (!payload) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Inserisci un prompt o testo da analizzare nel campo "prompt".'
    })
  }

  const verdict = inspectPayloadWithSentinelShield(payload)

  return {
    success: true,
    engine: 'Pulse Sentinel AI Shield v2.8.0-PURE-SQL-NEXT',
    verdict
  }
})