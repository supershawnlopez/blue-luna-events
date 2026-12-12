import { NextRequest, NextResponse } from 'next/server'
import { serverClient } from '@/lib/supabase'

// Public: someone opened a review link. Only bumps a counter on the matching
// client; never reveals anything. Studio previews (Monica testing) are skipped.
export async function POST(req: NextRequest) {
  if ((req.headers.get('referer') ?? '').includes('/studio')) return NextResponse.json({ ok: true })
  const { slug } = await req.json().catch(() => ({ slug: null }))
  if (typeof slug !== 'string' || !/^[a-z0-9-]{1,60}$/.test(slug)) return NextResponse.json({ ok: true })
  const db = serverClient()
  const { data } = await db.from('client_flags').select('client_key, review_open_count, review_opened_at').eq('review_slug', slug).maybeSingle()
  if (data) {
    await db.from('client_flags').update({
      review_open_count: (data.review_open_count ?? 0) + 1,
      review_opened_at: data.review_opened_at ?? new Date().toISOString(),
    }).eq('client_key', data.client_key)
  }
  return NextResponse.json({ ok: true })
}
