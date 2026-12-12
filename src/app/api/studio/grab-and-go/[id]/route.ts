import { NextRequest, NextResponse } from 'next/server'
import { serverClient } from '@/lib/supabase'
import { publishVersion } from '@/lib/estimateVersions'

export const dynamic = 'force-dynamic'

const STATUSES = ['new', 'time_set', 'closed']

// Monica set the time and texted the client ("Yes, sent"), or closed/reopened it.
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const body = await req.json().catch(() => ({}))
  const update: Record<string, unknown> = { updated_at: new Date().toISOString() }
  if (typeof body.status === 'string' && STATUSES.includes(body.status)) update.status = body.status
  if (typeof body.confirmed_time === 'string') update.confirmed_time = body.confirmed_time.slice(0, 40) || null

  const db = serverClient()
  const { data, error } = await db.from('grab_go_requests').update(update).eq('id', params.id).select('*').single()
  if (error || !data) return NextResponse.json({ error: error?.message ?? 'Not found' }, { status: 404 })

  // The text carried the estimate link: record it as sent, like copying the link does.
  if (update.status === 'time_set' && data.estimate_id) {
    try {
      await db.from('estimates').update({ status: 'sent' }).eq('id', data.estimate_id).eq('status', 'draft')
      await publishVersion(db, data.estimate_id)
    } catch (err) {
      console.error('Grab & Go estimate publish failed:', err)
    }
  }
  return NextResponse.json(data)
}
