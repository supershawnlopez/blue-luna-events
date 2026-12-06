import { NextRequest, NextResponse } from 'next/server'
import { serverClient } from '@/lib/supabase'
import { slugCandidates } from '@/lib/reviewLinks'

export const dynamic = 'force-dynamic'

export async function GET() {
  const { data, error } = await serverClient().from('client_flags').select('*')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data ?? [])
}

// One endpoint for the review-ask flow on a client card:
//   ensure   → make sure this client has a personal link (bluelunaevents.com/review/donna)
//   asked    → Monica opened Messages with the review text
//   reviewed / unreviewed → Monica's "Reviewed ⭐" tag
export async function POST(req: NextRequest) {
  const { client_key, display_name, action } = await req.json().catch(() => ({}))
  if (typeof client_key !== 'string' || !client_key || !['ensure', 'asked', 'reviewed', 'unreviewed'].includes(action)) {
    return NextResponse.json({ error: 'Bad request' }, { status: 400 })
  }
  const db = serverClient()
  let { data: row } = await db.from('client_flags').select('*').eq('client_key', client_key).maybeSingle()

  if (!row) {
    const { data: taken } = await db.from('client_flags').select('review_slug')
    const used = new Set((taken ?? []).map(t => t.review_slug))
    const slug = slugCandidates(String(display_name ?? 'friend')).find(s => !used.has(s)) ?? `thanks-${Date.now().toString(36)}`
    const ins = await db.from('client_flags').insert([{ client_key, display_name: display_name ?? null, review_slug: slug }]).select().single()
    if (ins.error) return NextResponse.json({ error: ins.error.message }, { status: 500 })
    row = ins.data
  }

  const now = new Date().toISOString()
  const patch =
    action === 'asked' ? { review_asked_at: now } :
    action === 'reviewed' ? { reviewed_at: now } :
    action === 'unreviewed' ? { reviewed_at: null } : null
  if (patch) {
    const upd = await db.from('client_flags').update(patch).eq('client_key', client_key).select().single()
    if (upd.error) return NextResponse.json({ error: upd.error.message }, { status: 500 })
    row = upd.data
  }
  return NextResponse.json(row)
}
