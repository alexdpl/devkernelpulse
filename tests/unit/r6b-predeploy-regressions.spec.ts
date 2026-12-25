import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

const read = (rel: string) => fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8')

describe('R6b Pre-Deploy Payments & Security Regressions', () => {
  it('paypal.post.ts verifica credenziali (503) e DB prima di creare ordine PayPal', () => {
    const src = read('server/api/checkout/paypal.post.ts')
    expect(src).toContain('statusCode: 503')
    expect(src.indexOf('await getDb()')).toBeLessThan(src.indexOf('/v2/checkout/orders'))
    expect(src).toContain('approveUrl')
  })

  it('paypal-capture.post.ts verifica DB PRIMA della capture PayPal ed è idempotente', () => {
    const src = read('server/api/checkout/paypal-capture.post.ts')
    expect(src).toContain('statusCode: 503')
    expect(src).toContain('ALREADY_COMPLETED')
    expect(src.indexOf('SELECT id, amount, status FROM orders')).toBeLessThan(src.indexOf('/capture'))
  })

  it('app/pages/shop/success.vue chiama /api/checkout/paypal-capture al ritorno PayPal', () => {
    const src = read('app/pages/shop/success.vue')
    expect(src).toContain('/api/checkout/paypal-capture')
    expect(src).toContain('paypalOrderId: token')
    expect(src).toContain("status === 'error'")
  })

  it('stripe webhook verifica payment_status paid e restituisce 500/503 per consentire retry', () => {
    const src = read('server/api/webhooks/stripe.post.ts')
    expect(src).toContain("session.payment_status !== 'paid'")
    expect(src).toContain('setResponseStatus(event, 503)')
    expect(src).toContain('setResponseStatus(event, 500)')
    expect(src).toContain("SET status = 'pending'")
  })

  it('brevo webhook è fail-closed con timingSafeEqual', () => {
    const src = read('server/api/webhooks/brevo.post.ts')
    expect(src).toContain('timingSafeEqual')
    expect(src).toContain('statusCode: 503')
    expect(src).not.toContain('if (expectedSecret && secretHeader !== expectedSecret)')
  })

  it('graphrag, contact, telemetry e sentinel-shield usano getTrustedClientIp', () => {
    for (const rel of [
      'server/api/tools/graphrag.post.ts',
      'server/api/contact.post.ts',
      'server/api/telemetry/ping.post.ts',
      'server/middleware/sentinel-shield.ts'
    ]) {
      const src = read(rel)
      expect(src).toContain('getTrustedClientIp')
      expect(src).not.toContain("getRequestIP(event, { xForwardedFor: true })")
      expect(src).not.toContain("getHeader(event, 'x-forwarded-for')")
      expect(src).not.toContain("getRequestHeader(event, 'x-forwarded-for')")
    }
    expect(read('server/api/tools/graphrag.post.ts')).toContain('dkp_public_demo_rate_limits')
  })

  it('auth.ts esclude /api/checkout/ e /api/webhooks/ dal blocco API_KEY legacy', () => {
    const src = read('server/middleware/auth.ts')
    expect(src).toContain("'/api/checkout/'")
    expect(src).toContain("'/api/webhooks/'")
  })

  it('admin/bounties.post.ts valida URL http/https e interi finiti', () => {
    const src = read('server/api/admin/bounties.post.ts')
    expect(src).toContain('isValidHttpUrl')
    expect(src).toContain('Number.isFinite')
    expect(src).toContain('Number.isSafeInteger')
  })
})
