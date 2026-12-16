// server/utils/orderReceipt.ts
import { dispatchNexusMail } from '~~/server/utils/mailNexus'

export interface OrderReceiptParams {
  customerEmail: string
  orderId: string | number
  productId: string
  productName: string
  amountEur: number
  provider: 'stripe' | 'paypal' | 'xp_checkout' | string
  billingCycle?: 'monthly' | 'one_time'
  licenseKey?: string
}

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export async function sendOrderReceiptEmail(params: OrderReceiptParams) {
  const email = String(params.customerEmail || '').trim().toLowerCase()
  if (!email || !email.includes('@')) {
    return { success: false, error: 'Email destinatario non valida' }
  }

  const amountFormatted = Number(params.amountEur || 0).toFixed(2).replace('.', ',')
  const isMonthly =
    params.billingCycle === 'monthly' ||
    params.productId.includes('saas') ||
    params.productId.includes('trinity')

  const now = new Date()
  const purchaseDate = now.toLocaleDateString('it-IT', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  })

  const nextRenewal = new Date(now)
  nextRenewal.setDate(nextRenewal.getDate() + 30)
  const nextRenewalDate = nextRenewal.toLocaleDateString('it-IT', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  })

  const subject = `Conferma acquisto DevKernelPulse — ${params.productName}, ${amountFormatted} €`

  const billingLineText = isMonthly
    ? `Prossimo rinnovo automatico: ${nextRenewalDate} a ${amountFormatted} €/mese. Puoi disdire in qualsiasi momento dalla dashboard (https://devkernelpulse.org/user/dashboard) o scrivendo a support@devkernelpulse.org.`
    : 'Nessun rinnovo: è stato un pagamento unico.'

  const billingLineHtml = isMonthly
    ? `<strong>Prossimo rinnovo automatico:</strong> ${escapeHtml(nextRenewalDate)} a <strong>${escapeHtml(amountFormatted)} &euro;/mese</strong>. Puoi disdire in qualsiasi momento dalla <a href="https://devkernelpulse.org/user/dashboard" style="color:#38bdf8;">Dashboard</a> o scrivendo a <a href="mailto:support@devkernelpulse.org" style="color:#34d399;">support@devkernelpulse.org</a>: il piano resta attivo fino alla fine del periodo gi&agrave; pagato.`
    : '<strong>Nessun rinnovo:</strong> &egrave; stato un pagamento unico.'

  const licenseBlockHtml = params.licenseKey
    ? `<div style="margin:14px 0;padding:12px 14px;background:#020420;border:1px solid #10b981;border-radius:8px;font-family:monospace;font-size:13px;color:#34d399;">
         <strong>Chiave / Licenza attivata:</strong> ${escapeHtml(params.licenseKey)}
       </div>`
    : ''

  const text = [
    'Grazie per il tuo acquisto su devkernelpulse.org.',
    '',
    `Riferimento ordine: #${params.orderId} (${String(params.provider).toUpperCase()})`,
    `Prodotto: ${params.productName}`,
    `Importo pagato: ${amountFormatted} € (IVA non esposta — regime non soggetto ad IVA, C.F. DPLLSN76A03E020X)`,
    `Data: ${purchaseDate}`,
    params.licenseKey ? `Chiave / Licenza attivata: ${params.licenseKey}` : '',
    billingLineText,
    '',
    'Accedi alla tua area riservata: https://devkernelpulse.org/user/dashboard',
    'Venditore: Alessandro De Paola — Torino (TO), Italia — C.F. DPLLSN76A03E020X',
    'Assistenza: support@devkernelpulse.org · Termini: https://devkernelpulse.org/legal/terms'
  ]
    .filter(Boolean)
    .join('\n')

  const html = `
    <div style="background:#020420;color:#e2e8f0;font-family:system-ui,-apple-system,sans-serif;padding:28px;border:1px solid #1e293b;border-radius:14px;max-width:600px;margin:auto;">
      <div style="font-family:monospace;font-size:11px;color:#34d399;letter-spacing:1px;text-transform:uppercase;font-weight:700;">
        DEVKERNELPULSE &bull; CONFERMA D'ORDINE &amp; RICEVUTA DIGITALE
      </div>
      <h2 style="color:#ffffff;margin:10px 0 14px;font-size:20px;">Grazie per il tuo acquisto su devkernelpulse.org</h2>
      <div style="background:#090d16;border:1px solid #1e293b;border-radius:10px;padding:16px;font-size:13px;line-height:1.7;color:#cbd5e1;">
        <div><strong>Riferimento ordine:</strong> #${escapeHtml(String(params.orderId))} (${escapeHtml(String(params.provider).toUpperCase())})</div>
        <div><strong>Prodotto:</strong> ${escapeHtml(params.productName)}</div>
        <div><strong>Importo pagato:</strong> <span style="color:#34d399;font-weight:700;">${escapeHtml(amountFormatted)} &euro;</span> <span style="color:#94a3b8;font-size:12px;">(IVA non esposta &mdash; C.F. DPLLSN76A03E020X)</span></div>
        <div><strong>Data:</strong> ${escapeHtml(purchaseDate)}</div>
      </div>
      ${licenseBlockHtml}
      <p style="font-size:13px;line-height:1.6;color:#cbd5e1;margin:16px 0;">
        ${billingLineHtml}
      </p>
      <p style="margin:20px 0;">
        <a href="https://devkernelpulse.org/user/dashboard" style="background:#10b981;color:#020420;padding:11px 18px;border-radius:8px;text-decoration:none;font-weight:800;font-family:monospace;font-size:13px;">
          Apri la Dashboard DKP &rarr;
        </a>
      </p>
      <hr style="border:none;border-top:1px solid #1e293b;margin:20px 0 12px;" />
      <p style="font-size:11px;color:#94a3b8;line-height:1.5;margin:0;">
        <strong>Venditore:</strong> Alessandro De Paola &mdash; Torino (TO), Italia &mdash; Cod. Fisc. DPLLSN76A03E020X<br/>
        <strong>Assistenza:</strong> <a href="mailto:support@devkernelpulse.org" style="color:#38bdf8;">support@devkernelpulse.org</a> &bull;
        <a href="https://devkernelpulse.org/legal/terms" style="color:#38bdf8;">Termini di Servizio &amp; Rimborsi</a>
      </p>
    </div>
  `

  return await dispatchNexusMail({
    to: email,
    subject,
    html,
    text,
    channel: 'transactional',
    idempotencyKey: `dkp-receipt-${params.provider}-${params.orderId}`
  })
}