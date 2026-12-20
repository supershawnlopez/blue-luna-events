'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import { loadStripe } from '@stripe/stripe-js'
import { Check, Copy, CreditCard, Download, MessageCircle, Phone, PartyPopper, Balloon, ShoppingBag, Clock, Truck, ExternalLink } from 'lucide-react'
import { SITE_CONFIG, labelForAddOn, labelForEventType } from '@/lib/config'
import { computeBalance, lineItemSavings, groupBySection, hasSourcedItems, isSingleLineSection, SECTION_STYLE, type EstimatePayment, type CustomItem, type EstimateSection } from '@/lib/estimateBalance'
import type { VersionEntry } from '@/lib/estimateVersions'
import { getDocumentLabel, isAccepted } from '@/lib/documentLabel'
import { LOST_REASONS } from '@/lib/lifecycle'
import { formatEventDate } from '@/lib/displayFormat'
import { clientLink, linkButtonText, linkTextLabel } from '@/lib/itemLinks'

type Estimate = {
  id: string
  client_name: string
  event_type?: string
  event_date?: string
  venue?: string
  package_name?: string
  add_ons?: string
  custom_items?: CustomItem[]
  quoted_total: number
  discount_type?: string | null
  discount_value?: number | null
  discount_note?: string | null
  deposit_type?: string | null
  deposit_value?: number | null
  accepted_at?: string | null
  declined?: boolean
  version?: number
  version_history?: VersionEntry[]
  valid_until?: string | null
  payments: EstimatePayment[]
}

function fmt(n: number) {
  // Whole dollars stay "$1,445"; cents always show two digits ("$391.50").
  const cents = Math.round(n * 100) % 100 !== 0
  return `$${n.toLocaleString("en-US", { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: 2 })}`
}

function shortDate(iso: string) {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(iso + 'T12:00:00') : new Date(iso)
  return d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
}

// "3 hours × $65/hr", "15% of sourced items" under Studio-priced lines.
function lineDetail(it: CustomItem): string | null {
  if (it.kind === 'hourly') return `${Number(it.hours)} hours × $${Number(it.rate)}/hr`
  if (it.kind === 'sourcing_fee' && it.feeType !== 'flat') return `${Number(it.feeValue)}% of sourced items`
  return null
}

const SECTION_ICONS: Record<EstimateSection, typeof Balloon> = { decor: Balloon, sourced: ShoppingBag, planning: Clock, delivery: Truck }

function firstName(name: string) {
  return name.trim().split(' ')[0]
}

function parseAddOns(raw?: string): string[] {
  if (!raw) return []
  try { return JSON.parse(raw) } catch { return [] }
}

const publishableKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
const stripePromise = publishableKey?.startsWith('pk_') ? loadStripe(publishableKey) : null

export default function ClientEstimateView({ estimate: initialEstimate, token }: { estimate: Estimate; token: string }) {
  const [est, setEst] = useState(initialEstimate)
  const [paying, setPaying] = useState(false)
  const [accepting, setAccepting] = useState(false)
  const [linkCopied, setLinkCopied] = useState(false)
  const [showCheckout, setShowCheckout] = useState(false)
  const [termsAccepted, setTermsAccepted] = useState(false)
  const [termsMessage, setTermsMessage] = useState('')
  const [paymentStatus, setPaymentStatus] = useState<'idle' | 'checking' | 'confirmed' | 'processing' | 'error'>('idle')
  const [paymentStatusMessage, setPaymentStatusMessage] = useState('')
  // "Not right now" — the client tells Monica why (Shawn, 2026-11-17).
  const [declineOpen, setDeclineOpen] = useState(false)
  const [declineReason, setDeclineReason] = useState('')
  const [declineNote, setDeclineNote] = useState('')
  const [declineSaving, setDeclineSaving] = useState(false)
  const [declineError, setDeclineError] = useState('')
  const [declined, setDeclined] = useState(!!initialEstimate.declined)
  const first = firstName(est.client_name)
  const addOns = parseAddOns(est.add_ons)
  const customItems = est.custom_items ?? []
  const balance = computeBalance(est, est.payments)
  const hasPaidAnything = balance.totalPaid > 0
  const accepted = isAccepted(est, balance.totalPaid)
  const docLabel = getDocumentLabel(accepted, balance)
  const isFullPaymentDue = hasPaidAnything || balance.suggestedDeposit >= balance.amountOwed
  const paymentAmount = isFullPaymentDue ? balance.amountOwed : balance.suggestedDeposit
  const paymentMode = isFullPaymentDue ? 'balance' : 'deposit'
  const paymentLabel = isFullPaymentDue ? `Pay Now — ${fmt(paymentAmount)}` : `Pay Deposit — ${fmt(paymentAmount)}`
  const shouldSuppressTracking = useCallback(() => {
    if (typeof window === 'undefined') return true
    return new URLSearchParams(window.location.search).get('preview') === 'studio' || document.referrer.includes('/studio')
  }, [])

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const sessionId = params.get('session_id')
    const checkoutComplete = params.get('checkout') === 'complete'
    if (!checkoutComplete || !sessionId) return

    let cancelled = false
    let attempts = 0

    async function checkPayment() {
      attempts += 1
      setPaymentStatus('checking')
      setPaymentStatusMessage('Checking your payment...')

      try {
        const res = await fetch('/api/stripe/estimate-payment-status', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionId, token }),
        })
        const data = await res.json()
        if (cancelled) return

        if (res.ok && (data.status === 'recorded' || data.status === 'already_recorded')) {
          setPaymentStatus('confirmed')
          setPaymentStatusMessage(`Payment received${data.amount ? `: ${fmt(Number(data.amount))}` : ''}. Updating your invoice...`)
          setTimeout(() => window.location.replace(`/q/${token}`), 1400)
          return
        }

        if (res.ok && data.status === 'processing' && attempts < 10) {
          setPaymentStatus('processing')
          setPaymentStatusMessage('Your card payment is still processing. This page will keep checking.')
          setTimeout(checkPayment, 3000)
          return
        }

        setPaymentStatus('error')
        setPaymentStatusMessage('We could not confirm the payment yet. Please text Monica before trying again.')
      } catch {
        if (cancelled) return
        if (attempts < 10) {
          setPaymentStatus('processing')
          setPaymentStatusMessage('Still checking your payment. Please keep this page open.')
          setTimeout(checkPayment, 3000)
          return
        }
        setPaymentStatus('error')
        setPaymentStatusMessage('We could not confirm the payment yet. Please text Monica before trying again.')
      }
    }

    checkPayment()

    return () => {
      cancelled = true
    }
  }, [token])

  useEffect(() => {
    if (shouldSuppressTracking() || document.visibilityState !== 'visible') return
    const today = new Date().toISOString().slice(0, 10)
    const key = `invoice_viewed:${token}:${today}`
    if (sessionStorage.getItem(key)) return
    sessionStorage.setItem(key, '1')
    logClientActivity('invoice_viewed')
  }, [shouldSuppressTracking, token])

  async function handleDecline() {
    if (!declineReason) { setDeclineError('Please pick the closest reason.'); return }
    setDeclineSaving(true)
    setDeclineError('')
    const res = await fetch(`/api/q/${token}/decline`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: declineReason, note: declineNote }),
    })
    setDeclineSaving(false)
    if (res.ok) { setDeclined(true); setDeclineOpen(false) }
    else {
      const data = await res.json().catch(() => null)
      setDeclineError(data?.error || 'Something went wrong. Please try again.')
    }
  }

  async function handleAccept() {
    if (!termsAccepted) {
      setTermsMessage('Please review and agree to the balloon decor terms before accepting.')
      return
    }
    setAccepting(true)
    const res = await fetch(`/api/q/${token}/accept`, { method: 'POST' })
    const data = await res.json()
    setAccepting(false)
    if (res.ok && data.accepted_at) setEst(prev => ({ ...prev, accepted_at: data.accepted_at }))
  }

  async function handlePay() {
    if (!termsAccepted) {
      setTermsMessage('Please review and agree to the balloon decor terms before payment.')
      return
    }
    if (!shouldSuppressTracking()) {
      logClientActivity('payment_button_clicked', { amount: paymentAmount, ui_mode: stripePromise ? 'embedded' : 'hosted' })
    }

    if (stripePromise) {
      setShowCheckout(true)
      return
    }

    setPaying(true)
    const res = await fetch('/api/stripe/estimate-checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ estimateId: est.id, mode: paymentMode, uiMode: 'hosted' }),
    })
    const data = await res.json()
    if (data.url) {
      if (!shouldSuppressTracking()) {
        logClientActivity('checkout_started', { amount: paymentAmount, ui_mode: 'hosted', checkout_session_id: data.sessionId })
      }
      window.location.assign(data.url)
    }
    else setPaying(false)
  }

  async function copyInvoiceLink() {
    await navigator.clipboard.writeText(window.location.href)
    setLinkCopied(true)
    setTimeout(() => setLinkCopied(false), 2500)
  }

  return (
    <div style={{ minHeight: '100vh', background: '#F7F5F2', fontFamily: 'Inter, -apple-system, sans-serif', WebkitFontSmoothing: 'antialiased' }}>

      {/* Header */}
      <div style={{ background: '#0D0F0F', padding: '36px 24px' }}>
        <div style={{ maxWidth: '560px', margin: '0 auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <Image src="/images/logo-white.png" alt="Blue Luna Events" width={220} height={70} style={{ height: '54px', width: 'auto', objectFit: 'contain', display: 'block', marginBottom: '8px' }} priority />
            <p style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.5)', margin: 0 }}>Your {docLabel}</p>
          </div>
          <a href={`/api/studio/estimates/${est.id}/pdf`} style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: '8px', padding: '8px 14px', color: 'rgba(255,255,255,0.7)', fontSize: '0.78rem', fontWeight: 600, textDecoration: 'none' }}>
            <Download size={14} /> PDF
          </a>
        </div>
      </div>

      <div style={{ maxWidth: '560px', margin: '0 auto', padding: '28px 20px 60px' }}>

        {/* Greeting */}
        <div style={{ marginBottom: '24px' }}>
          <h1 style={{ fontSize: '1.6rem', fontWeight: 700, color: '#0D0F0F', marginBottom: '6px', fontFamily: 'Cormorant Garamond, Georgia, serif' }}>
            {balance.isPaidInFull
              ? <>Hi {first}! Here&apos;s your receipt. ✨</>
              : accepted
                ? <>Hi {first}! Here&apos;s your invoice. ✨</>
                : <>Hi {first}! Here&apos;s your estimate. ✨</>}
          </h1>
          <p style={{ fontSize: '0.88rem', color: '#6B7280', lineHeight: 1.6, margin: 0 }}>
            {balance.isPaidInFull
              ? "You're all paid up — thank you!"
              : accepted
                ? 'Review your remaining balance below. Monica will confirm final details as your date approaches.'
                : "Review your selections below. Accept your estimate when everything looks right — then a deposit locks in your event date."}
          </p>
        </div>

        {/* Status banner */}
        {paymentStatus !== 'idle' && !balance.isPaidInFull && (
          <div style={{ background: paymentStatus === 'error' ? 'rgba(248,113,113,0.1)' : 'rgba(91,191,191,0.1)', border: `1px solid ${paymentStatus === 'error' ? 'rgba(248,113,113,0.25)' : 'rgba(91,191,191,0.25)'}`, borderRadius: '12px', padding: '14px 18px', marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Check size={18} color={paymentStatus === 'error' ? '#f87171' : '#5BBFBF'} />
            <p style={{ fontSize: '0.85rem', color: '#0D0F0F', fontWeight: 600, margin: 0 }}>{paymentStatusMessage}</p>
          </div>
        )}
        {balance.isPaidInFull && (
          <div style={{ background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.25)', borderRadius: '12px', padding: '14px 18px', marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Check size={18} color="#22c55e" />
            <p style={{ fontSize: '0.85rem', color: '#0D0F0F', fontWeight: 600, margin: 0 }}>Paid in full — you&apos;re all set! Monica will see you on {est.event_date ? formatEventDate(est.event_date) : 'your event day'}.</p>
          </div>
        )}
        {hasPaidAnything && !balance.isPaidInFull && (
          <div style={{ background: 'rgba(91,191,191,0.1)', border: '1px solid rgba(91,191,191,0.25)', borderRadius: '12px', padding: '14px 18px', marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Check size={18} color="#5BBFBF" />
            <p style={{ fontSize: '0.85rem', color: '#0D0F0F', fontWeight: 600, margin: 0 }}>{fmt(balance.totalPaid)} received so far. {fmt(balance.amountOwed)} remaining.</p>
          </div>
        )}
        {accepted && !hasPaidAnything && (
          <div style={{ background: 'rgba(91,191,191,0.1)', border: '1px solid rgba(91,191,191,0.25)', borderRadius: '12px', padding: '14px 18px', marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '10px' }}>
            <PartyPopper size={18} color="#5BBFBF" />
            <p style={{ fontSize: '0.85rem', color: '#0D0F0F', fontWeight: 600, margin: 0 }}>{isFullPaymentDue ? `You're all set! Complete your ${fmt(paymentAmount)} payment below.` : "Estimate accepted 🎉 One last step — your deposit locks in your event date."}</p>
          </div>
        )}

        {(est.version ?? 1) > 1 && (() => {
          const latest = (est.version_history ?? [])[(est.version_history ?? []).length - 1]
          return (
            <div style={{ background: 'white', border: '1px solid #E5E7EB', borderRadius: '12px', padding: '14px 18px', marginBottom: '20px' }}>
              <p style={{ fontSize: '0.85rem', color: '#0D0F0F', fontWeight: 700, margin: 0 }}>
                Updated{latest ? ` ${shortDate(latest.at)}` : ''} · Version {est.version}
              </p>
              {latest && latest.changes.length > 0 && (
                <div style={{ marginTop: '8px' }}>
                  <p style={{ fontSize: '12px', fontWeight: 600, color: '#6B7280', margin: '0 0 4px' }}>What changed</p>
                  {latest.changes.map((c, i) => (
                    <p key={i} style={{ fontSize: '12.5px', color: '#374151', margin: '2px 0 0', lineHeight: 1.45 }}>• {c}</p>
                  ))}
                </div>
              )}
            </div>
          )
        })()}

        {/* Event details card */}
        <div style={{ background: 'white', borderRadius: '16px', border: '1px solid #E5E7EB', overflow: 'hidden', marginBottom: '16px' }}>
          <div style={{ padding: '16px 20px', borderBottom: '1px solid #F3F4F6' }}>
            <p style={{ fontSize: '10px', fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', color: '#9CA3AF', margin: 0 }}>Event Details</p>
          </div>
          <div style={{ padding: '4px 0' }}>
            {([
              { label: 'Name', value: est.client_name },
              est.event_type ? { label: 'Event', value: labelForEventType(est.event_type) } : null,
              est.event_date ? { label: 'Date', value: formatEventDate(est.event_date) } : null,
              est.venue ? { label: 'Venue', value: est.venue } : null,
              est.valid_until && !accepted ? { label: 'Prices held', value: `Until ${shortDate(est.valid_until)}` } : null,
            ].filter((row): row is { label: string; value: string } => row !== null)).map((row, i) => (
              <div key={i} style={{ display: 'flex', padding: '10px 20px', borderBottom: '1px solid #F9FAFB' }}>
                <p style={{ width: '90px', fontSize: '12px', fontWeight: 600, color: '#9CA3AF', flexShrink: 0, margin: 0 }}>{row.label}</p>
                <p style={{ fontSize: '13px', fontWeight: 500, color: '#0D0F0F', margin: 0 }}>{row.value}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Line items: each part of the estimate is its own card (color stripe +
            icon). A section with one line named like it shows once. */}
        {(est.package_name || addOns.length > 0) && (
          <div style={{ background: 'white', borderRadius: '16px', border: '1px solid #E5E7EB', overflow: 'hidden', marginBottom: '14px' }}>
            {est.package_name && (
              <div style={{ padding: '14px 20px', borderBottom: addOns.length > 0 ? '1px solid #F3F4F6' : 'none' }}>
                <p style={{ fontSize: '14px', fontWeight: 600, color: '#0D0F0F', marginBottom: '2px' }}>{est.package_name} Package</p>
                <p style={{ fontSize: '12px', color: '#9CA3AF', margin: 0 }}>Base package</p>
              </div>
            )}
            {addOns.map((a, i) => (
              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 20px', borderBottom: i < addOns.length - 1 ? '1px solid #F3F4F6' : 'none' }}>
                <p style={{ fontSize: '13px', color: '#374151', margin: 0 }}>{labelForAddOn(a)}</p>
                <p style={{ fontSize: '13px', color: '#9CA3AF', margin: 0 }}>Add-on</p>
              </div>
            ))}
          </div>
        )}
        {groupBySection(customItems).map(group => {
          const st = SECTION_STYLE[group.id]
          const Icon = SECTION_ICONS[group.id]
          const one = isSingleLineSection(group)
          const l0 = group.lines[0]
          const l0saved = lineItemSavings(l0)
          return (
            <div key={group.id} style={{ background: 'white', borderRadius: '16px', borderTop: `4px solid ${st.color}`, boxShadow: '0 1px 2px rgba(0,0,0,0.04), 0 6px 18px rgba(60,50,40,0.07)', overflow: 'hidden', marginBottom: '14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '16px 20px 12px' }}>
                <span style={{ width: '30px', height: '30px', borderRadius: '9px', background: st.soft, color: st.color, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <Icon size={16} />
                </span>
                <p style={{ flex: 1, minWidth: 0, margin: 0, fontFamily: 'Cormorant Garamond, Georgia, serif', fontSize: '19px', fontWeight: 700, lineHeight: 1.15, color: '#0D0F0F' }}>{group.label}</p>
                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                  {one && l0saved > 0 && (
                    <span style={{ display: 'block', fontSize: '12px', color: '#9CA3AF', textDecoration: 'line-through' }}>{fmt(Number(l0.listPrice ?? l0.price))}</span>
                  )}
                  <span style={{ fontSize: '15px', fontWeight: 700, color: '#0D0F0F' }}>{fmt(group.subtotal)}</span>
                </div>
              </div>
              {one ? (
                <div style={{ padding: '0 20px 16px 60px' }}>
                  {lineDetail(l0) && <p style={{ fontSize: '13px', color: '#374151', margin: 0 }}>{lineDetail(l0)}</p>}
                  {l0.description && <p style={{ fontSize: '12.5px', color: '#6B7280', margin: '2px 0 0', whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{l0.description}</p>}
                  <ItemLink item={l0} />
                  {l0saved > 0 && (
                    <p style={{ fontSize: '12px', color: '#3A8F8F', margin: '3px 0 0', fontWeight: 600 }}>
                      You save {fmt(l0saved)}{l0.discountNote ? ` — ${l0.discountNote}` : ''}
                    </p>
                  )}
                </div>
              ) : (
                <>
                  {group.lines.map((it, i) => {
                    const saved = lineItemSavings(it)
                    const detail = lineDetail(it)
                    return (
                      <div key={`c${i}`} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', padding: '11px 20px', borderTop: '1px solid #F3F1EE' }}>
                        <div style={{ minWidth: 0, marginRight: '12px' }}>
                          <p style={{ fontSize: '13.5px', fontWeight: 600, color: '#0D0F0F', margin: 0 }}>{it.label}</p>
                          {detail && <p style={{ fontSize: '12.5px', color: '#374151', margin: '2px 0 0' }}>{detail}</p>}
                          {it.description && <p style={{ fontSize: '12.5px', color: '#6B7280', margin: '2px 0 0', whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{it.description}</p>}
                          <ItemLink item={it} />
                          {saved > 0 && (
                            <p style={{ fontSize: '12px', color: '#3A8F8F', margin: '3px 0 0', fontWeight: 600 }}>
                              You save {fmt(saved)}{it.discountNote ? ` — ${it.discountNote}` : ''}
                            </p>
                          )}
                        </div>
                        <div style={{ flexShrink: 0, textAlign: 'right' }}>
                          {saved > 0 && (
                            <span style={{ fontSize: '12px', color: '#9CA3AF', textDecoration: 'line-through', display: 'block' }}>{fmt(Number(it.listPrice ?? it.price))}</span>
                          )}
                          <span style={{ fontSize: '13.5px', color: '#0D0F0F', fontWeight: 600 }}>{fmt(it.price)}</span>
                        </div>
                      </div>
                    )
                  })}
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '11px 20px', background: '#FAF8F5', borderTop: '1px solid #F0ECE6', fontSize: '12.5px', fontWeight: 600, color: '#6B7280' }}>
                    <span>{group.label} subtotal</span>
                    <span>{fmt(group.subtotal)}</span>
                  </div>
                </>
              )}
            </div>
          )
        })}
        {!est.package_name && addOns.length === 0 && customItems.length === 0 && (
          <div style={{ background: 'white', borderRadius: '16px', border: '1px solid #E5E7EB', padding: '14px 20px', marginBottom: '16px' }}>
            <p style={{ fontSize: '13px', color: '#9CA3AF', margin: 0 }}>Custom {docLabel.toLowerCase()} — see pricing below.</p>
          </div>
        )}

        {/* Pricing summary */}
        <div style={{ background: 'white', borderRadius: '16px', boxShadow: '0 1px 2px rgba(0,0,0,0.04), 0 6px 18px rgba(60,50,40,0.07)', overflow: 'hidden', marginTop: '22px', marginBottom: '24px' }}>
          <div style={{ padding: '4px 0' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '14px 20px', borderBottom: '1px solid #F3F4F6' }}>
              <p style={{ fontSize: '14px', fontWeight: 600, color: '#0D0F0F', margin: 0 }}>Subtotal</p>
              <p style={{ fontSize: '15px', fontWeight: 600, color: '#0D0F0F', margin: 0 }}>{fmt(balance.grossSubtotal)}</p>
            </div>
            {balance.lineDiscountAmount > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 20px', borderBottom: '1px solid #F3F4F6' }}>
                <p style={{ fontSize: '13px', color: '#374151', margin: 0 }}>Your savings</p>
                <p style={{ fontSize: '14px', fontWeight: 600, color: '#3A8F8F', margin: 0 }}>-{fmt(balance.lineDiscountAmount)}</p>
              </div>
            )}
            {balance.discountAmount > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 20px', borderBottom: '1px solid #F3F4F6' }}>
                <p style={{ fontSize: '13px', color: '#374151', margin: 0 }}>Discount{est.discount_note ? ` — ${est.discount_note}` : ''}</p>
                <p style={{ fontSize: '14px', fontWeight: 600, color: '#3A8F8F', margin: 0 }}>-{fmt(balance.discountAmount)}</p>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '14px 20px', borderBottom: '1px solid #F3F4F6' }}>
              <p style={{ fontSize: '14px', fontWeight: 700, color: '#0D0F0F', margin: 0 }}>Total</p>
              <p style={{ fontSize: '18px', fontWeight: 700, color: '#0D0F0F', margin: 0 }}>{fmt(balance.finalTotal)}</p>
            </div>
            {balance.totalSavings > 0 && (
              <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '10px 20px', borderBottom: '1px solid #F3F4F6' }}>
                <p style={{ fontSize: '12.5px', fontWeight: 600, color: '#3A8F8F', margin: 0 }}>You&apos;re saving {fmt(balance.totalSavings)} with Monica</p>
              </div>
            )}
            {hasPaidAnything && (
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 20px', borderBottom: '1px solid #F3F4F6' }}>
                <p style={{ fontSize: '13px', color: '#374151', margin: 0 }}>Paid so far</p>
                <p style={{ fontSize: '14px', fontWeight: 600, color: '#0D0F0F', margin: 0 }}>{fmt(balance.totalPaid)}</p>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '14px 20px', background: balance.isPaidInFull ? 'rgba(34,197,94,0.06)' : 'rgba(201,169,110,0.06)' }}>
              <p style={{ fontSize: '14px', fontWeight: 700, color: '#0D0F0F', margin: 0 }}>{balance.isPaidInFull ? 'Status' : 'Amount Due'}</p>
              <p style={{ fontSize: '16px', fontWeight: 700, color: balance.isPaidInFull ? '#22c55e' : '#0D0F0F', margin: 0 }}>{balance.isPaidInFull ? 'Paid in Full ✓' : fmt(balance.amountOwed)}</p>
            </div>
          </div>
        </div>

        {/* Accept / Payment CTA */}
        {!balance.isPaidInFull && (
          <div style={{ background: 'white', borderRadius: '14px', border: '1px solid #E5E7EB', padding: '16px', marginBottom: '14px' }}>
            {hasSourcedItems(customItems) && (
              <div style={{ marginBottom: '14px', paddingBottom: '14px', borderBottom: '1px solid #F3F4F6' }}>
                <p style={{ fontSize: '12.5px', fontWeight: 700, color: '#0D0F0F', margin: '0 0 6px' }}>About the items we source for you</p>
                {[
                  'Sourced items are paid in full when Monica orders them.',
                  'Once ordered, they can’t be refunded or returned.',
                  'Blue Luna isn’t responsible for delays or problems caused by outside stores or shipping, but Monica will always do her best to find a replacement.',
                ].map((t, i) => (
                  <p key={i} style={{ fontSize: '12px', color: '#6B7280', margin: '3px 0 0', lineHeight: 1.5 }}>• {t}</p>
                ))}
              </div>
            )}
            <label style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', fontSize: '12px', color: '#6B7280', lineHeight: 1.55 }}>
              <input
                type="checkbox"
                checked={termsAccepted}
                onChange={e => {
                  setTermsAccepted(e.target.checked)
                  if (e.target.checked) setTermsMessage('')
                }}
                style={{ marginTop: '3px' }}
              />
              <span>
                I have reviewed and agree to the Blue Luna Events balloon decor terms, including outdoor conditions, venue access, guest interaction, and rental-equipment responsibility{hasSourcedItems(customItems) ? ', and the sourced-items terms above' : ''}.{' '}
                <a href="/terms/balloon-decor" target="_blank" rel="noreferrer" style={{ color: '#3A8F8F', fontWeight: 700 }}>
                  View terms
                </a>
              </span>
            </label>
            {termsMessage && (
              <p style={{ color: '#B91C1C', fontSize: '12px', lineHeight: 1.45, margin: '10px 0 0' }}>{termsMessage}</p>
            )}
          </div>
        )}
        {!accepted && (
          <button
            onClick={handleAccept}
            disabled={accepting}
            style={{
              width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px',
              background: accepting ? '#9CA3AF' : '#5BBFBF', color: '#0D0F0F',
              border: 'none', borderRadius: '14px', padding: '18px',
              fontSize: '1rem', fontWeight: 700, cursor: accepting ? 'not-allowed' : 'pointer',
              boxShadow: accepting ? 'none' : '0 6px 24px rgba(91,191,191,0.35)',
              marginBottom: '12px',
            }}
          >
            <Check size={18} />
            {accepting ? 'One sec…' : 'Accept This Estimate'}
          </button>
        )}
        {!accepted && !hasPaidAnything && !declined && !declineOpen && (
          <button
            onClick={() => setDeclineOpen(true)}
            style={{ display: 'block', margin: '0 auto 16px', background: 'none', border: 'none', color: '#6B7280', fontSize: '0.85rem', fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: '3px', cursor: 'pointer', padding: '6px' }}
          >
            Not right now
          </button>
        )}
        {declineOpen && !declined && (
          <div style={{ background: 'white', borderRadius: '14px', border: '1px solid #E5E7EB', padding: '18px', marginBottom: '14px' }}>
            <p style={{ fontSize: '0.98rem', fontWeight: 700, color: '#0D0F0F', margin: '0 0 4px' }}>No problem, {first}.</p>
            <p style={{ fontSize: '0.84rem', color: '#6B7280', margin: '0 0 14px', lineHeight: 1.5 }}>Mind sharing why? It helps Monica, and she won&apos;t pressure you.</p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
              {LOST_REASONS.map(r => {
                const on = declineReason === r.id
                return (
                  <button key={r.id} onClick={() => { setDeclineReason(r.id); setDeclineError('') }}
                    style={{ padding: '9px 13px', borderRadius: '999px', border: on ? '1.5px solid #3A8F8F' : '1px solid #D1D5DB', background: on ? 'rgba(91,191,191,0.14)' : 'white', color: on ? '#1F5F5F' : '#374151', fontSize: '0.82rem', fontWeight: 600, cursor: 'pointer' }}>
                    {r.label}
                  </button>
                )
              })}
            </div>
            <textarea
              value={declineNote}
              onChange={e => setDeclineNote(e.target.value)}
              placeholder="Anything else? (optional)"
              rows={2}
              style={{ width: '100%', boxSizing: 'border-box', border: '1px solid #D1D5DB', borderRadius: '10px', padding: '10px 12px', fontSize: '16px', color: '#111827', resize: 'vertical', marginBottom: '12px', fontFamily: 'inherit' }}
            />
            {declineError && <p style={{ color: '#B91C1C', fontSize: '12px', margin: '0 0 10px' }}>{declineError}</p>}
            <div style={{ display: 'flex', gap: '10px' }}>
              <button onClick={() => setDeclineOpen(false)} style={{ flex: 1, padding: '13px', borderRadius: '12px', border: '1px solid #D1D5DB', background: 'white', color: '#374151', fontWeight: 600, fontSize: '0.9rem', cursor: 'pointer' }}>Back</button>
              <button onClick={handleDecline} disabled={declineSaving} style={{ flex: 1, padding: '13px', borderRadius: '12px', border: 'none', background: '#0D0F0F', color: 'white', fontWeight: 700, fontSize: '0.9rem', cursor: 'pointer', opacity: declineSaving ? 0.6 : 1 }}>
                {declineSaving ? 'Sending…' : 'Send to Monica'}
              </button>
            </div>
          </div>
        )}
        {declined && !hasPaidAnything && (
          <div style={{ background: 'white', borderRadius: '14px', border: '1px solid #E5E7EB', padding: '18px', marginBottom: '14px', textAlign: 'center' }}>
            <p style={{ fontSize: '0.98rem', fontWeight: 700, color: '#0D0F0F', margin: '0 0 6px' }}>Thanks for letting us know.</p>
            <p style={{ fontSize: '0.84rem', color: '#6B7280', margin: 0, lineHeight: 1.5 }}>If anything changes, this estimate is still here, and Monica would love to help with your next celebration.</p>
          </div>
        )}
        {accepted && !balance.isPaidInFull && (
          <button
            onClick={handlePay}
            disabled={paying}
            style={{
              width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px',
              background: paying ? '#9CA3AF' : '#5BBFBF', color: '#0D0F0F',
              border: 'none', borderRadius: '14px', padding: '18px',
              fontSize: '1rem', fontWeight: 700, cursor: paying ? 'not-allowed' : 'pointer',
              boxShadow: paying ? 'none' : '0 6px 24px rgba(91,191,191,0.35)',
              marginBottom: '12px',
            }}
          >
            <CreditCard size={18} />
            {paying ? 'Opening secure Blue Luna checkout…' : paymentLabel}
          </button>
        )}

        {showCheckout && (
          <EmbeddedCheckout
            estimateId={est.id}
            mode={paymentMode}
            amount={paymentAmount}
            trackingSuppressed={shouldSuppressTracking()}
            onCheckoutStarted={checkoutSessionId => logClientActivity('checkout_started', { amount: paymentAmount, ui_mode: 'embedded', checkout_session_id: checkoutSessionId })}
            onClose={() => setShowCheckout(false)}
          />
        )}

        {accepted && !balance.isPaidInFull && (
          <div style={{ background: 'white', borderRadius: '14px', border: '1px solid #E5E7EB', padding: '16px', marginBottom: '16px' }}>
            <p style={{ fontSize: '13px', fontWeight: 700, color: '#0D0F0F', margin: '0 0 4px' }}>Company browser blocking the payment?</p>
            <p style={{ fontSize: '12px', color: '#6B7280', lineHeight: 1.55, margin: '0 0 12px' }}>Some protected work browsers block secure card checkout. Copy this invoice link and open it in regular Chrome or Safari, or text Monica and she&apos;ll help right away.</p>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={copyInvoiceLink}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: '#0D0F0F', color: 'white', border: 'none', borderRadius: '10px', padding: '10px 14px', fontWeight: 700, fontSize: '0.78rem', cursor: 'pointer' }}
              >
                {linkCopied ? <Check size={14} /> : <Copy size={14} />}
                {linkCopied ? 'Copied' : 'Copy Invoice Link'}
              </button>
              <a href={`sms:${SITE_CONFIG.phoneRaw}`} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: 'white', border: '1.5px solid #E5E7EB', color: '#374151', borderRadius: '10px', padding: '10px 14px', fontWeight: 600, fontSize: '0.78rem', textDecoration: 'none' }}>
                <MessageCircle size={14} /> Text Monica
              </a>
            </div>
          </div>
        )}

        {/* Download PDF */}
        <a
          href={`/api/studio/estimates/${est.id}/pdf`}
          style={{
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', width: '100%',
            background: 'transparent', border: '1.5px solid #E5E7EB', borderRadius: '14px', padding: '14px',
            fontSize: '0.9rem', fontWeight: 600, color: '#374151', textDecoration: 'none', marginBottom: '24px',
          }}
        >
          <Download size={16} /> Download {docLabel} as PDF
        </a>

        {/* Monica contact */}
        <div style={{ background: 'white', borderRadius: '14px', border: '1px solid #E5E7EB', padding: '20px', textAlign: 'center' }}>
          <p style={{ fontSize: '14px', fontWeight: 700, color: '#0D0F0F', marginBottom: '4px' }}>Questions? Monica is here.</p>
          <p style={{ fontSize: '13px', color: '#6B7280', marginBottom: '16px' }}>She personally handles every event.</p>
          <div style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}>
            <a href={`tel:${SITE_CONFIG.phoneRaw}`} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: '#0D0F0F', color: 'white', borderRadius: '10px', padding: '10px 18px', fontWeight: 700, fontSize: '0.82rem', textDecoration: 'none' }}>
              <Phone size={14} /> Call Monica
            </a>
            <a href={`sms:${SITE_CONFIG.phoneRaw}`} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: 'white', border: '1.5px solid #E5E7EB', color: '#374151', borderRadius: '10px', padding: '10px 18px', fontWeight: 600, fontSize: '0.82rem', textDecoration: 'none' }}>
              💬 Text
            </a>
          </div>
        </div>

      </div>
    </div>
  )

  function logClientActivity(type: string, extra?: Record<string, unknown>) {
    const sessionKey = 'blue_luna_invoice_session'
    let sessionId = sessionStorage.getItem(sessionKey)
    if (!sessionId) {
      sessionId = crypto.randomUUID()
      sessionStorage.setItem(sessionKey, sessionId)
    }

    fetch(`/api/q/${token}/activity`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type, session_id: sessionId, ...extra }),
      keepalive: true,
    }).catch(() => {})
  }
}

function EmbeddedCheckout({
  estimateId,
  mode,
  amount,
  trackingSuppressed,
  onCheckoutStarted,
  onClose,
}: {
  estimateId: string
  mode: 'deposit' | 'balance'
  amount: number
  trackingSuppressed: boolean
  onCheckoutStarted: (checkoutSessionId?: string) => void
  onClose: () => void
}) {
  const mountRef = useRef<HTMLDivElement | null>(null)
  const checkoutRef = useRef<{ destroy: () => void } | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true

    async function mountCheckout() {
      try {
        const stripe = await stripePromise
        if (!stripe || !mountRef.current) throw new Error('Payment setup is unavailable.')

        const checkout = await stripe.createEmbeddedCheckoutPage({
          fetchClientSecret: async () => {
            const res = await fetch('/api/stripe/estimate-checkout', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ estimateId, mode, uiMode: 'embedded' }),
            })
            const data = await res.json()
            if (!res.ok || !data.clientSecret) throw new Error(data.error ?? 'Could not start payment.')
            if (!trackingSuppressed) onCheckoutStarted(data.sessionId)
            return data.clientSecret
          },
        })

        if (!active || !mountRef.current) {
          checkout.destroy()
          return
        }

        checkoutRef.current = checkout
        checkout.mount(mountRef.current)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not start payment.')
      }
    }

    mountCheckout()

    return () => {
      active = false
      checkoutRef.current?.destroy()
      checkoutRef.current = null
    }
  }, [amount, estimateId, mode, onCheckoutStarted, trackingSuppressed])

  return (
    <div style={{ background: 'white', borderRadius: '14px', border: '1px solid #E5E7EB', padding: '16px', marginBottom: '16px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', marginBottom: '12px' }}>
        <p style={{ fontSize: '13px', fontWeight: 700, color: '#0D0F0F', margin: 0 }}>Secure Blue Luna card checkout</p>
        <button type="button" onClick={onClose} style={{ background: 'transparent', border: 'none', color: '#6B7280', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}>Close</button>
      </div>
      {error ? (
        <p style={{ fontSize: '12px', color: '#B91C1C', lineHeight: 1.55, margin: 0 }}>{error} If you are using a protected work browser, copy the invoice link below and open it in regular Chrome or Safari.</p>
      ) : (
        <div ref={mountRef} style={{ minHeight: '520px' }} />
      )}
    </div>
  )
}

// The link Monica chose to show on a line: a soft teal pill ("View on Amazon")
// or a small underlined link. Private links never render (and the server
// already removed them from this page's data).
function ItemLink({ item }: { item: { link?: string | null; linkShow?: string | null } }) {
  const shown = clientLink(item)
  if (!shown) return null
  if (shown.show === 'text') {
    return (
      <a href={shown.url} target="_blank" rel="noopener noreferrer nofollow"
        style={{ display: 'inline-block', marginTop: '6px', fontSize: '12.5px', fontWeight: 600, color: '#2E7F7F', textDecoration: 'underline', textUnderlineOffset: '3px' }}>
        {linkTextLabel(shown.url)}
      </a>
    )
  }
  return (
    <a href={shown.url} target="_blank" rel="noopener noreferrer nofollow"
      style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', marginTop: '8px', padding: '7px 13px', minHeight: '34px', borderRadius: '999px', background: '#E8F5F5', color: '#2E7F7F', fontSize: '12.5px', fontWeight: 600, textDecoration: 'none' }}>
      {linkButtonText(shown.url)} <ExternalLink size={13} aria-hidden="true" />
    </a>
  )
}
