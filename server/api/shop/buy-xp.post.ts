// server/api/shop/buy-xp.post.ts
import { defineEventHandler, createError } from 'h3'

// Endpoint disabilitato: l'accredito XP avviene solo dopo conferma pagamento
// via webhook Stripe (/api/webhooks/stripe) o capture PayPal (/api/checkout/paypal-capture).
export default defineEventHandler(async () => {
  throw createError({
    statusCode: 402,
    statusMessage: 'Pagamento richiesto: completa l’acquisto del pacchetto XP tramite checkout Stripe o PayPal nello Shop.'
  })
})