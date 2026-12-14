// server/utils/ai.ts

export type OpenRouterRoutingMode = 'realtime' | 'balanced' | 'batch'

export const AI_MODELS = {
  SENTINEL: 'nvidia/nemotron-3.5-lightning:free',
  MODERATOR: 'google/gemma-4-26b-a4b-it:free',
  TRINITY: 'google/gemma-4-31b-it:free',
  FLASH: 'nvidia/nemotron-3.5-lightning:free',
  CODER: 'google/gemma-4-31b-it:free',
  PRO: 'nvidia/nemotron-3-ultra-550b-a55b:free'
} as const

export const OPENROUTER_MODEL_MAP: Record<string, string> = {
  'sentinel': AI_MODELS.SENTINEL,
  'moderator': AI_MODELS.MODERATOR,
  'trinity': AI_MODELS.TRINITY,
  'dkp-flash': AI_MODELS.FLASH,
  'dkp-coder': AI_MODELS.CODER,
  'dkp-pro': AI_MODELS.PRO
}

export function buildOpenRouterProviderConfig(
  routing: OpenRouterRoutingMode = 'balanced',
  requireParameters = false
) {
  const base = {
    allow_fallbacks: true,
    ...(requireParameters ? { require_parameters: true } : {})
  }

  if (routing === 'realtime') {
    return {
      ...base,
      preferred_max_latency: { p90: 4 },
      sort: 'throughput'
    }
  }

  if (routing === 'batch') {
    return {
      ...base,
      sort: 'price'
    }
  }

  return {
    ...base,
    preferred_max_latency: { p90: 6 },
    sort: 'price'
  }
}

interface CallAiOptions {
  model?: string
  prompt: string
  systemPrompt?: string
  temperature?: number
  maxTokens?: number
  routing?: OpenRouterRoutingMode
}

export async function callOpenRouterAI(options: CallAiOptions) {
  const config = useRuntimeConfig()

  const apiKey = process.env.OPENROUTER_API_KEY ||
                 process.env.PROVIDER_API_KEY ||
                 config.openrouterApiKey

  if (!apiKey) {
    throw new Error('OPENROUTER_API_KEY mancante nel file .env')
  }

  const requestedModel = options.model?.toLowerCase() || 'sentinel'
  const resolvedModel = OPENROUTER_MODEL_MAP[requestedModel] || options.model || AI_MODELS.SENTINEL
  const fallbackModels = Array.from(
    new Set([resolvedModel, AI_MODELS.MODERATOR, AI_MODELS.FLASH])
  )

  const messages: Array<{ role: string; content: string }> = []
  if (options.systemPrompt) {
    messages.push({ role: 'system', content: options.systemPrompt })
  }
  messages.push({ role: 'user', content: options.prompt })

  const response = await $fetch<any>('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'HTTP-Referer': 'https://devkernelpulse.org',
      'X-Title': 'DevKernelPulse Sentinel & Services',
      'Content-Type': 'application/json'
    },
    body: {
      model: resolvedModel,
      models: fallbackModels,
      messages,
      temperature: options.temperature ?? 0.3,
      max_tokens: options.maxTokens ?? 4096,
      provider: buildOpenRouterProviderConfig(options.routing ?? 'realtime', false)
    }
  })

  return {
    content: response.choices?.[0]?.message?.content || '',
    modelUsed: response.model || resolvedModel,
    usage: response.usage || null
  }
}