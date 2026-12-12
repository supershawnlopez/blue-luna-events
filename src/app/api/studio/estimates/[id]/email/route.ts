import { NextRequest, NextResponse } from 'next/server'
import { Resend } from 'resend'
import { serverClient } from '@/lib/supabase'
import { publishVersion } from '@/lib/estimateVersions'
import { SITE_CONFIG } from '@/lib/config'
import { renderEstimatePdf, type EstimateRow } from '@/lib/estimatePdf'
import { logEstimateActivity } from '@/lib/estimateActivity'

import { buildEstimateEmail } from '@/lib/estimateEmail'

function shareUrlFor(req: NextRequest, token: string) {
  const host = req.headers.get('host') ?? 'bluelunaevents.com'
  const protocol = host.includes('localhost') ? 'http' : 'https'
  return `${protocol}://${host}/q/${token}`
}

// Studio's "Preview as client": the exact email (subject + HTML), nothing sent.
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const supabase = serverClient()
  const [{ data: est, error }, { data: payments }] = await Promise.all([
    supabase.from('estimates').select('*').eq('id', params.id).single(),
    supabase.from('estimate_payments').select('*').eq('estimate_id', params.id).order('created_at', { ascending: true }),
  ])
  if (error || !est) return NextResponse.json({ error: 'Estimate not found' }, { status: 404 })
  const { subject, html } = buildEstimateEmail(est, payments ?? [], shareUrlFor(req, est.share_token))
  return NextResponse.json({ subject, html, to: est.client_email ?? null })
}

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  if (!process.env.RESEND_API_KEY) {
    return NextResponse.json({ error: 'Email is not configured' }, { status: 500 })
  }

  const body = await req.json().catch(() => ({}))
  const supabase = serverClient()

  // The client is about to get the link: lock in this version first.
  await publishVersion(supabase, params.id)

  const [{ data: est, error }, { data: payments }] = await Promise.all([
    supabase.from('estimates').select('*').eq('id', params.id).single(),
    supabase.from('estimate_payments').select('*').eq('estimate_id', params.id).order('created_at', { ascending: true }),
  ])

  if (error || !est) {
    return NextResponse.json({ error: 'Estimate not found' }, { status: 404 })
  }

  const recipient = (body.to as string) || est.client_email
  if (!recipient) {
    return NextResponse.json({ error: 'No recipient email' }, { status: 400 })
  }

  const pdfBuffer = await renderEstimatePdf(est as EstimateRow, payments ?? [])

  const { subject, html, docLabel } = buildEstimateEmail(est, payments ?? [], shareUrlFor(req, est.share_token))

  const resend = new Resend(process.env.RESEND_API_KEY)
  const { data, error: sendError } = await resend.emails.send({
    from: `Monica at Blue Luna Events <monica@bluelunaevents.com>`,
    replyTo: SITE_CONFIG.email,
    to: [recipient],
    subject,
    html,
    attachments: [{
      filename: `blue-luna-estimate-${est.client_name.replace(/\s+/g, '-').toLowerCase()}.pdf`,
      content: pdfBuffer.toString('base64'),
    }],
  })

  if (sendError) {
    console.error('Estimate email failed to send:', sendError)
    return NextResponse.json({ error: sendError.message }, { status: 500 })
  }

  // Emailing it to the client IS sending it — a draft that's been emailed
  // should never still read as "Draft" in the Estimates list.
  if (est.status === 'draft') {
    try {
      await supabase.from('estimates').update({ status: 'sent' }).eq('id', params.id)
    } catch (err) {
      console.error('Failed to mark estimate as sent:', err)
    }
  }

  try {
    await logEstimateActivity({
      estimateId: params.id,
      type: 'estimate_sent',
      recipient,
      actorType: 'studio',
      metadata: { document_label: docLabel, resend_id: data?.id ?? null },
    })
  } catch (err) {
    console.error('Failed to log estimate-email activity:', err)
  }

  return NextResponse.json({ ok: true, sentTo: recipient, resendId: data?.id })
}
