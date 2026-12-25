// server/api/checkout/paypal-capture.post.ts
import { sql } from 'drizzle-orm'
import { getDb } from '~~/server/utils/db'
import { generateLicenseKey } from '~~/server/utils/license'
import { sendOrderReceiptEmail } from '~~/server/utils/orderReceipt'
import { fulfillXpPackIfApplicable } from '~~/server/utils/fulfillXpPack'

function getPayPalConfig() {
  const clientId = String(process.env.PAYPAL_CLIENT_ID || '').trim()
  const clientSecret = String(process.env.PAYPAL_CLIENT_SECRET || '').trim()
  const mode = String(process.env.PAYPAL_MODE || 'sandbox').trim().toLowerCase()
  if (!clientId || !clientSecret) {
    throw createError({ statusCode: 503, statusMessage: 'Credenziali PayPal non configurate sul server.' })
  }
  const baseUrl = mode === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com'
  return { clientId, clientSecret, baseUrl }
}

async function getPayPalAccessToken() {
  const { clientId, clientSecret, baseUrl } = getPayPalConfig()
  const auth = Buffer.from(clientId + ':' + clientSecret).toString('base64')
  const res: any = await $fetch(baseUrl + '/v1/oauth2/token', {
    method: 'POST',
    headers: {
      'Authorization': 'Basic ' + auth,
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: 'grant_type=client_credentials'
  })
  return { token: res.access_token, baseUrl }
}

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    const paypalOrderId = String(body?.paypalOrderId || '').trim()

    if (!paypalOrderId || !/^[A-Za-z0-9_-]{8,64}$/.test(paypalOrderId)) {
      throw createError({ statusCode: 400, statusMessage: 'ID Ordine PayPal mancante o non valido.' })
    }

    getPayPalConfig()
    const db = await getDb()
    if (!db) {
      throw createError({ statusCode: 503, statusMessage: 'Database non disponibile.' })
    }

    // Verifica ordine nel DB PRIMA di eseguire la capture verso PayPal
    const existingRes: any = await db.execute(sql`
      SELECT id, amount, status FROM orders
      WHERE payment_intent_id = ${paypalOrderId}
        AND payment_provider = 'paypal'
      LIMIT 1;
    `)
    const existingOrder = existingRes?.rows?.[0] || existingRes?.[0]
    if (!existingOrder) {
      throw createError({ statusCode: 404, statusMessage: 'Ordine PayPal non trovato.' })
    }
    if (existingOrder.status === 'completed') {
      return { success: true, status: 'ALREADY_COMPLETED', alreadyProcessed: true }
    }
    if (existingOrder.status !== 'pending') {
      return { success: false, status: 'ORDER_NOT_PENDING' }
    }

    const { token, baseUrl } = await getPayPalAccessToken()
    const captureData: any = await $fetch(baseUrl + '/v2/checkout/orders/' + encodeURIComponent(paypalOrderId) + '/capture', {
      method: 'POST',
      headers: {
        'Authorization': 'Bearer ' + token,
        'Content-Type': 'application/json'
      }
    })

    if (captureData.status === 'COMPLETED') {
      const capture = captureData.purchase_units?.[0]?.payments?.captures?.[0]
      const capturedCurrency = String(capture?.amount?.currency_code || '').toUpperCase()
      const capturedValue = Number(capture?.amount?.value)
      if (!Number.isFinite(capturedValue) || capturedCurrency !== 'EUR' || Math.abs(Number(existingOrder.amount) - capturedValue) > 0.01) {
        throw createError({ statusCode: 400, statusMessage: 'Importo o valuta PayPal non coerenti con l’ordine.' })
      }

      const orderResult: any = await db.execute(sql`
        UPDATE orders
        SET status = 'completed', updated_at = NOW()
        WHERE id = ${existingOrder.id}
          AND status = 'pending'
        RETURNING id, customer_email, product_id, product_name, amount;
      `)

      const order = orderResult?.rows?.[0] || orderResult?.[0]
      if (!order) {
        return { success: true, status: 'ALREADY_COMPLETED', alreadyProcessed: true }
      }

      const prefix = String(order.product_id || '').includes('crawler') ? 'CRW' : 'DKP'
      const licenseKey = generateLicenseKey(prefix)

      await db.execute(sql`
        INSERT INTO licenses (order_id, license_key, customer_email, product_id, status, max_downloads)
        VALUES (${order.id}, ${licenseKey}, ${order.customer_email}, ${order.product_id}, 'active', 10);
      `)

      await fulfillXpPackIfApplicable(db, {
        productId: String(order.product_id || '').trim(),
        customerEmail: String(order.customer_email || '').trim(),
        paymentRef: paypalOrderId
      }).catch((xpErr: any) => console.warn('[PAYPAL XP FULFILL WARN]:', xpErr?.message))

      await sendOrderReceiptEmail({
        customerEmail: order.customer_email,
        orderId: order.id,
        productId: order.product_id,
        productName: order.product_name || order.product_id,
        amountEur: Number(order.amount || 0),
        provider: 'paypal',
        billingCycle: 'one_time',
        licenseKey
      }).catch((mailErr: any) => console.warn('[PAYPAL RECEIPT MAIL WARN]:', mailErr?.message))

      return {
        success: true,
        status: 'COMPLETED',
        licenseKey
      }
    }

    return { success: false, status: captureData.status }
  } catch (err: any) {
    if (err?.statusCode) throw err
    console.error('[PAYPAL CAPTURE ERROR]:', err?.message)
    throw createError({ statusCode: 500, statusMessage: err?.message || 'Errore Capture PayPal' })
  }
})
