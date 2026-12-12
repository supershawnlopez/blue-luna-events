import { NextRequest, NextResponse } from 'next/server'
import { serverClient } from '@/lib/supabase'
import type { CustomItem } from '@/lib/estimateBalance'

export const dynamic = 'force-dynamic'

// Turn a Grab & Go request into Monica's normal estimate (same link, deposit,
// receipts). Running it twice returns the same estimate.
export async function POST(_req: NextRequest, { params }: { params: { id: string } }) {
  const db = serverClient()
  const { data: r, error } = await db.from('grab_go_requests').select('*').eq('id', params.id).single()
  if (error || !r) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  if (r.estimate_id) {
    const { data: est } = await db.from('estimates').select('id, share_token').eq('id', r.estimate_id).maybeSingle()
    if (est) return NextResponse.json(est)
  }

  const lines: CustomItem[] = (r.items as { label: string; detail: string; price: number }[]).map(l => ({
    label: l.label, description: l.detail, price: Number(l.price), section: 'decor',
  }))
  if (r.how === 'delivery' && r.delivery_fee != null) {
    lines.push({ label: 'Delivery', description: r.delivery_area ? `${r.delivery_area}, about ${r.delivery_miles} miles` : undefined, price: Number(r.delivery_fee), section: 'delivery' })
  }
  if (Number(r.rental_deposit) > 0) {
    lines.push({ label: 'Rental damage deposit (refundable)', description: 'Returned once the rentals come back in good shape.', price: Number(r.rental_deposit), section: 'delivery' })
  }
  const total = lines.reduce((a, l) => a + l.price, 0)
  const deposit = Math.round(total / 2 * 100) / 100

  const { data: est, error: insErr } = await db.from('estimates').insert([{
    client_name: r.client_name,
    client_email: r.client_email,
    client_phone: r.client_phone,
    event_date: r.event_date,
    venue: r.how === 'delivery' ? r.address : 'Grab & Go pickup',
    package_name: 'Grab & Go',
    custom_items: lines,
    quoted_total: total,
    deposit_amount: deposit,
    balance_amount: Math.round((total - deposit) * 100) / 100,
    notes: `Grab & Go ${r.how === 'pickup' ? 'pickup' : 'delivery'}${r.confirmed_time ? ' at ' + r.confirmed_time : ''}.${r.note ? ' Client note: ' + r.note : ''}`,
    status: 'draft',
  }]).select('id, share_token').single()
  if (insErr || !est) return NextResponse.json({ error: insErr?.message ?? 'Could not make the estimate' }, { status: 500 })

  await db.from('grab_go_requests').update({ estimate_id: est.id, updated_at: new Date().toISOString() }).eq('id', r.id)
  return NextResponse.json(est)
}
