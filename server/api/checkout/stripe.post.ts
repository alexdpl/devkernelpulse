// server/api/checkout/stripe.post.ts
import Stripe from 'stripe'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { SERVER_PLAN_PRICES_EUR } from '~~/server/utils/shopCatalog'


export default defineEventHandler(async (event) => {
  try {
    const config = useRuntimeConfig()
    const secretKey = config.stripeSecretKey || process.env.STRIPE_SECRET_KEY || ''
    if (!secretKey) {
      throw createError({
        statusCode: 503,
        statusMessage: 'STRIPE_SECRET_KEY non configurata sul server.'
      })
    }

    const stripe = new Stripe(secretKey)
    const body = await readBody(event)
    const productId = String(body?.productId || '').trim()
    const customerEmail = String(body?.customerEmail || '').trim().toLowerCase()

    if (!productId || !customerEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) {
      throw createError({
        statusCode: 400,
        statusMessage: 'productId e un indirizzo customerEmail valido sono obbligatori.'
      })
    }

    const catalogItem = SERVER_PLAN_PRICES_EUR[productId]
    if (!catalogItem) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Prodotto non valido o non presente nel catalogo.'
      })
    }

    const amountEur = catalogItem.amountEur
    const resolvedName = catalogItem.name
    const checkoutMode: 'subscription' | 'payment' = catalogItem.mode

    const db = await getDb()
    if (!db) {
      throw createError({ statusCode: 500, statusMessage: 'Database Neon non disponibile.' })
    }

    const siteUrl = String(
      process.env.NUXT_PUBLIC_SITE_URL ||
      process.env.PUBLIC_SITE_URL ||
      process.env.SITE_URL ||
      (process.env.NODE_ENV === 'production' ? 'https://devkernelpulse.org' : 'http://localhost:3000')
    ).replace(/\/+$/, '')

    const session = await stripe.checkout.sessions.create({
      customer_email: customerEmail,
      line_items: [
        {
          price_data: {
            currency: 'eur',
            product_data: {
              name: resolvedName,
              description: 'DevKernelPulse v2.8.0-PURE-SQL-NEXT (' + productId + ')'
            },
            unit_amount: Math.round(amountEur * 100),
            ...(checkoutMode === 'subscription' ? { recurring: { interval: 'month' } } : {})
          },
          quantity: 1
        }
      ],
      mode: checkoutMode,
      success_url: siteUrl + '/shop/success?session_id={CHECKOUT_SESSION_ID}&provider=stripe',
      cancel_url: siteUrl + '/shop?canceled=true',
      metadata: {
        productId,
        customerEmail,
        billingCycle: checkoutMode === 'subscription' ? 'monthly' : 'one_time'
      }
    })

    await db.execute(sql`
      INSERT INTO orders (
        customer_email,
        product_id,
        product_name,
        amount,
        currency,
        payment_provider,
        payment_intent_id,
        status
      )
      VALUES (
        ${customerEmail},
        ${productId},
        ${resolvedName},
        ${amountEur},
        'EUR',
        'stripe',
        ${session.id},
        'pending'
      );
    `)

    return {
      success: true,
      checkoutUrl: session.url,
      sessionId: session.id,
      mode: checkoutMode
    }
  } catch (err: any) {
    if (err?.statusCode) throw err
    console.error('[STRIPE CHECKOUT ERROR]:', err?.message)
    throw createError({
      statusCode: 500,
      statusMessage: err?.message || 'Errore creazione sessione Stripe'
    })
  }
})