// server/api/webhooks/stripe.post.ts
import Stripe from 'stripe'
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { generateLicenseKey } from '~~/server/utils/license'
import { sendOrderReceiptEmail } from '~~/server/utils/orderReceipt'
import { fulfillXpPackIfApplicable } from '~~/server/utils/fulfillXpPack'

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig()
  const secretKey = config.stripeSecretKey || process.env.STRIPE_SECRET_KEY || ''
  const webhookSecret = config.stripeWebhookSecret || process.env.STRIPE_WEBHOOK_SECRET || ''
  const sig = getHeader(event, 'stripe-signature')

  let stripeEvent: Stripe.Event

  try {
    const rawBody = await readRawBody(event)
    if (!rawBody || !sig || !webhookSecret || !secretKey) {
      throw new Error('Firma, raw body o configurazione Stripe mancante')
    }

    const stripe = new Stripe(secretKey)
    stripeEvent = stripe.webhooks.constructEvent(rawBody, sig, webhookSecret)
  } catch (err: any) {
    console.error('[STRIPE WEBHOOK SIG ERROR]:', err?.message)
    setResponseStatus(event, 400)
    return 'Webhook Error: ' + (err?.message || 'Invalid signature')
  }

  if (stripeEvent.type === 'checkout.session.completed') {
    const session = stripeEvent.data.object as Stripe.Checkout.Session
    if (session.payment_status && session.payment_status !== 'paid') {
      return { received: true, status: 'awaiting_payment' }
    }

    const sessionId = session.id
    const fallbackEmail = session.customer_details?.email || session.metadata?.customerEmail || ''
    const fallbackProductId = session.metadata?.productId || 'sentinel-saas-pro'

    const db = await getDb()
    if (!db) {
      setResponseStatus(event, 503)
      return { received: false, error: 'DB_UNAVAILABLE' }
    }

    let updatedOrderId: any = null
    try {
      const orderResult: any = await db.execute(sql`
        UPDATE orders
        SET status = 'completed', updated_at = NOW()
        WHERE payment_intent_id = ${sessionId}
          AND status = 'pending'
        RETURNING id, status, customer_email, product_id, product_name, amount;
      `)

      const orderRow = (Array.isArray(orderResult) ? orderResult : (orderResult?.rows || []))[0]
      const orderId = orderRow?.id
      updatedOrderId = orderId ?? null

      if (orderId) {
        const customerEmail = String(orderRow?.customer_email || fallbackEmail || '').trim()
        const productId = String(orderRow?.product_id || fallbackProductId || '').trim()

        const existingLic: any = await db.execute(sql`
          SELECT license_key FROM licenses WHERE order_id = ${orderId} LIMIT 1;
        `)
        const existingRow = (Array.isArray(existingLic) ? existingLic : (existingLic?.rows || []))[0]

        if (!existingRow?.license_key) {
          const prefix = productId.includes('openui') ? 'OUI' : productId.includes('vault') ? 'VLT' : 'SNT'
          const licenseKey = generateLicenseKey(prefix)

          await db.execute(sql`
            INSERT INTO licenses (
              order_id,
              license_key,
              customer_email,
              product_id,
              status,
              max_downloads
            )
            VALUES (
              ${orderId},
              ${licenseKey},
              ${customerEmail},
              ${productId},
              'active',
              25
            );
          `)

          await sendOrderReceiptEmail({
            customerEmail,
            orderId,
            productId,
            productName: orderRow?.product_name || productId,
            amountEur: Number(orderRow?.amount || (session.amount_total ? session.amount_total / 100 : 19)),
            provider: 'stripe',
            billingCycle: session.mode === 'subscription' ? 'monthly' : 'one_time',
            licenseKey
          }).catch((mailErr: any) => console.warn('[STRIPE RECEIPT MAIL WARN]:', mailErr?.message))

          await fulfillXpPackIfApplicable(db, {
            productId,
            customerEmail,
            paymentRef: sessionId
          }).catch((xpErr: any) => console.warn('[STRIPE XP FULFILL WARN]:', xpErr?.message))

          console.log('[STRIPE SUCCESS] Ordine', orderId, 'completato. Licenza:', licenseKey)
        }
      }
    } catch (dbErr: any) {
      console.error('[STRIPE WEBHOOK DB ERROR]:', dbErr?.message)
      if (updatedOrderId !== null) {
        await db.execute(sql`
          UPDATE orders
          SET status = 'pending', updated_at = NOW()
          WHERE id = ${updatedOrderId} AND status = 'completed';
        `).catch(() => null)
      }
      setResponseStatus(event, 500)
      return { received: false, error: 'DB_ERROR' }
    }
  }

  return { received: true }
})
