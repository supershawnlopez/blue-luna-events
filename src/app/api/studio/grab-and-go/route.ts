import { NextRequest, NextResponse } from 'next/server'
import { serverClient } from '@/lib/supabase'

export const dynamic = 'force-dynamic'

// Monica's Grab & Go requests, newest first, plus her saved pickup address.
export async function GET() {
  const db = serverClient()
  const [{ data, error }, { data: setting }] = await Promise.all([
    db.from('grab_go_requests').select('*').order('created_at', { ascending: false }).limit(200),
    db.from('studio_settings').select('value').eq('key', 'pickup_address').maybeSingle(),
  ])
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  const ids = (data ?? []).map(r => r.estimate_id).filter(Boolean)
  let tokens: Record<string, string> = {}
  if (ids.length) {
    const { data: ests } = await db.from('estimates').select('id, share_token').in('id', ids)
    tokens = Object.fromEntries((ests ?? []).map(e => [e.id, e.share_token]))
  }
  const requests = (data ?? []).map(r => ({ ...r, share_token: r.estimate_id ? tokens[r.estimate_id] ?? null : null }))
  return NextResponse.json({ requests, pickupAddress: setting?.value ?? '' })
}

// Save the pickup address used in her confirmation texts (never shown on the website).
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}))
  const value = typeof body.pickupAddress === 'string' ? body.pickupAddress.trim().slice(0, 300) : ''
  const { error } = await serverClient().from('studio_settings')
    .upsert({ key: 'pickup_address', value, updated_at: new Date().toISOString() })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true, pickupAddress: value })
}
