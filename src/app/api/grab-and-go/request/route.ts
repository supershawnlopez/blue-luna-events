import { NextResponse } from 'next/server'
import { Resend } from 'resend'
import { SITE_CONFIG } from '@/lib/config'
import { serverClient } from '@/lib/supabase'
import { sendPush } from '@/lib/push'
import { priceLine, deliveryFor, RENTAL_DEPOSIT, RENTAL_TERMS, MIN_DAYS_AHEAD, TIME_WINDOWS, type PricedLine } from '@/lib/grabAndGo'

export const dynamic = 'force-dynamic'

const clean = (v: unknown, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const money = (n: number) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })
const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))

// Today's date in Tucson (Arizona has no daylight saving), as YYYY-MM-DD.
function azToday() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Phoenix' }).format(new Date())
}
function addDaysIso(iso: string, n: number) {
  const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
function niceDate(iso: string) {
  return new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' })
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null)
  if (!body || typeof body !== 'object') return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 400 })

  const name = clean(body.name, 120)
  const phoneDigits = clean(body.phone, 40).replace(/\D/g, '')
  const email = clean(body.email, 200).toLowerCase()
  const contactPref = body.contactPref === 'call' ? 'call' : 'text'
  const how = body.how === 'delivery' ? 'delivery' : body.how === 'pickup' ? 'pickup' : ''
  const zip = clean(body.zip, 5).replace(/\D/g, '')
  const address = clean(body.address, 300)
  const date = clean(body.date, 10)
  const timeWindow = TIME_WINDOWS.find(w => w === body.timeWindow) ?? ''
  const note = clean(body.note, 1200)

  if (!name) return NextResponse.json({ error: 'Please add your name.' }, { status: 400 })
  if (phoneDigits.length < 10) return NextResponse.json({ error: 'Please add a mobile number so Monica can reach you.' }, { status: 400 })
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: 'Please add a valid email.' }, { status: 400 })
  if (!how) return NextResponse.json({ error: 'Please choose pickup or delivery.' }, { status: 400 })
  if (how === 'delivery' && (zip.length !== 5 || !address)) return NextResponse.json({ error: 'Please add the delivery address and ZIP code.' }, { status: 400 })
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < addDaysIso(azToday(), MIN_DAYS_AHEAD)) {
    return NextResponse.json({ error: `Please pick a day at least ${MIN_DAYS_AHEAD} days from today.` }, { status: 400 })
  }
  if (!timeWindow) return NextResponse.json({ error: 'Please pick morning, afternoon or evening.' }, { status: 400 })

  const rawItems: unknown[] = Array.isArray(body.items) ? body.items.slice(0, 20) : []
  const lines = rawItems.map(priceLine)
  if (!lines.length || lines.some(l => !l)) return NextResponse.json({ error: 'One of your items needs another look. Please go back and check it.' }, { status: 400 })
  const items = lines as PricedLine[]
  if (how === 'pickup' && items.some(l => l.mustDeliver)) {
    return NextResponse.json({ error: 'Arches that big need delivery. Please choose delivery.' }, { status: 400 })
  }

  const hasRental = items.some(l => l.rental)
  if (hasRental && body.rentalTermsAgreed !== true) {
    return NextResponse.json({ error: 'Please read and agree to the rental terms.' }, { status: 400 })
  }

  const delivery = how === 'delivery' ? deliveryFor(zip) : null
  const deliveryFee = how === 'delivery' ? (delivery?.fee ?? null) : 0
  const subtotal = items.reduce((a, l) => a + l.price, 0)
  const rentalDeposit = hasRental ? RENTAL_DEPOSIT : 0
  const total = subtotal + (deliveryFee ?? 0) + rentalDeposit
  const phone = phoneDigits.length === 10 ? `(${phoneDigits.slice(0, 3)}) ${phoneDigits.slice(3, 6)}-${phoneDigits.slice(6)}` : phoneDigits

  const db = serverClient()
  const { data: row, error } = await db.from('grab_go_requests').insert([{
    client_name: name, client_phone: phone, client_email: email, contact_pref: contactPref,
    items: items.map(({ label, detail, price, rental }) => ({ label, detail, price, rental })),
    how, zip: how === 'delivery' ? zip : null, address: how === 'delivery' ? address : null,
    delivery_miles: delivery?.miles ?? null, delivery_area: delivery?.area ?? null, delivery_fee: deliveryFee,
    subtotal, rental_deposit: rentalDeposit, total, event_date: date, time_window: timeWindow, note: note || null,
    rental_terms_agreed_at: hasRental ? new Date().toISOString() : null,
  }]).select('id').single()

  if (error || !row) {
    console.error('Grab & Go request save failed:', error)
    return NextResponse.json({ error: 'We could not send your request. Please try again or call (520) 222-6142.' }, { status: 500 })
  }

  const first = name.split(/\s+/)[0]
  const when = `${niceDate(date)}, ${timeWindow.toLowerCase()}`
  const howText = how === 'pickup' ? 'Pickup at the studio' : `Delivery to ${address} (${zip})`
  const feeText = how === 'pickup' ? 'Free' : deliveryFee === null ? 'Monica will quote it' : money(deliveryFee)

  if (process.env.RESEND_API_KEY) {
    const resend = new Resend(process.env.RESEND_API_KEY)
    const rows = items.map(l => `<tr><td style="padding:8px 0;border-bottom:1px solid #eee"><b>${esc(l.label)}</b><br><span style="color:#6B7280;font-size:13px">${esc(l.detail)}</span></td><td style="padding:8px 0;border-bottom:1px solid #eee;text-align:right;white-space:nowrap">${money(l.price)}</td></tr>`).join('')
    const extra = `<tr><td style="padding:8px 0;border-bottom:1px solid #eee">${esc(how === 'pickup' ? 'Pickup' : 'Delivery' + (delivery ? ` · ${delivery.area}, about ${delivery.miles} miles` : ''))}</td><td style="padding:8px 0;border-bottom:1px solid #eee;text-align:right">${feeText}</td></tr>`
      + (rentalDeposit ? `<tr><td style="padding:8px 0;border-bottom:1px solid #eee">Rental damage deposit (refundable)</td><td style="padding:8px 0;border-bottom:1px solid #eee;text-align:right">${money(rentalDeposit)}</td></tr>` : '')
      + `<tr><td style="padding:10px 0;font-weight:600">Estimated total</td><td style="padding:10px 0;text-align:right;font-weight:600">${money(total)}</td></tr>`
    const table = `<table style="width:100%;border-collapse:collapse;font-size:15px">${rows}${extra}</table>`
    const terms = `<ul style="margin:8px 0 0;padding-left:18px;color:#4B5563;font-size:14px;line-height:1.6">${RENTAL_TERMS.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`
    const wrap = (inner: string) => `<div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#0D0F0F">${inner}</div>`

    const toMonica = wrap(`<h2 style="font-family:Georgia,serif;font-weight:400;margin:0 0 6px">New Grab &amp; Go request</h2>
      <p style="margin:0 0 16px;color:#6B7280">${esc(name)} · ${esc(phone)} · ${esc(email)}<br>Wants a <b>${contactPref === 'call' ? 'call' : 'text'}</b></p>
      <p style="margin:0 0 16px"><b>${esc(when)}</b><br>${esc(howText)}</p>${table}
      ${note ? `<p style="margin:16px 0 0"><b>Note:</b> ${esc(note)}</p>` : ''}
      ${hasRental ? `<p style="margin:16px 0 0"><b>Agreed to the rental terms</b> when ordering.</p>${terms}` : ''}
      <p style="margin:20px 0 0"><a href="https://bluelunaevents.com/studio/grab-and-go" style="color:#3A8F8F">Open it in Studio to set the time</a></p>`)
    const toClient = wrap(`<h2 style="font-family:Georgia,serif;font-weight:400;margin:0 0 6px">We got your request, ${esc(first)}!</h2>
      <p style="margin:0 0 16px;color:#4B5563">Thank you for choosing Blue Luna Events. Monica will ${contactPref === 'call' ? 'call' : 'text'} you at ${esc(phone)} to confirm your time, usually within a day. Nothing has been charged. Once the time is set, she'll send a link for your deposit.</p>
      <p style="margin:0 0 16px"><b>${esc(when)}</b><br>${esc(howText)}</p>${table}
      ${hasRental ? `<p style="margin:16px 0 0"><b>The rental terms you agreed to</b></p>${terms}` : ''}
      <p style="margin:20px 0 0;color:#6B7280;font-size:14px">Questions? Call or text (520) 222-6142.<br>— Monica</p>`)

    const [a, b] = await Promise.all([
      resend.emails.send({ from: 'Blue Luna Events <notifications@bluelunaevents.com>', to: [SITE_CONFIG.email], replyTo: email, subject: `Grab & Go request — ${name} · ${niceDate(date)}`, html: toMonica }),
      resend.emails.send({ from: 'Monica at Blue Luna Events <notifications@bluelunaevents.com>', to: [email], replyTo: SITE_CONFIG.email, subject: 'We got your Grab & Go request', html: toClient }),
    ])
    if (a.error) console.error('Grab & Go email to Monica failed:', a.error)
    if (b.error) console.error('Grab & Go confirmation email failed:', b.error)
  }

  try {
    await sendPush('🎈 New Grab & Go request', `${name} · ${niceDate(date)} · ${money(total)}`, '/studio/grab-and-go')
  } catch (err) {
    console.error('Grab & Go push failed:', err)
  }

  return NextResponse.json({ ok: true, id: row.id })
}
