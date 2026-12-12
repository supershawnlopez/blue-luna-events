'use client'

import { useEffect, useMemo, useState } from 'react'
import { Phone, MessageSquare, X, ChevronRight, ShoppingBag, MapPin, Check } from 'lucide-react'
import StudioNav from '@/components/studio/StudioNav'
import { smsHref } from '@/lib/reviewLinks'
import { WINDOW_TIMES } from '@/lib/grabAndGo'

type Item = { label: string; detail: string; price: number; rental: boolean }
type Req = {
  id: string
  created_at: string
  client_name: string
  client_phone: string
  client_email: string
  contact_pref: 'text' | 'call'
  items: Item[]
  how: 'pickup' | 'delivery'
  zip: string | null
  address: string | null
  delivery_miles: number | null
  delivery_area: string | null
  delivery_fee: number | null
  subtotal: number
  rental_deposit: number
  total: number
  event_date: string
  time_window: string
  confirmed_time: string | null
  note: string | null
  status: 'new' | 'time_set' | 'closed'
  estimate_id: string | null
  share_token: string | null
}

const money = (n: number) => '$' + (Number.isInteger(n) ? n.toLocaleString() : n.toFixed(2))
const dayLabel = (d: string, long = false) =>
  new Date(d.slice(0, 10) + 'T00:00:00').toLocaleDateString('en-US', long ? { weekday: 'long', month: 'long', day: 'numeric' } : { weekday: 'short', month: 'short', day: 'numeric' })
const firstName = (n: string) => n.trim().split(/\s+/)[0] || 'there'

const STATUS: Record<Req['status'], { label: string; color: string }> = {
  new: { label: 'Set the time', color: 'var(--s-accent)' },
  time_set: { label: 'Time set', color: 'var(--s-gold)' },
  closed: { label: 'Closed', color: 'rgba(var(--s-fg), 0.35)' },
}

const label: React.CSSProperties = { fontSize: '10px', fontWeight: 800, letterSpacing: '0.18em', color: 'rgba(var(--s-fg), 0.4)', textTransform: 'uppercase', margin: '0 0 8px' }
const card: React.CSSProperties = { background: 'rgba(var(--s-fg), 0.04)', border: '1px solid rgba(var(--s-fg), 0.08)', borderRadius: '14px', padding: '14px 16px', marginBottom: '14px' }
const chip = (on: boolean): React.CSSProperties => ({ padding: '9px 13px', borderRadius: '99px', border: `1px solid ${on ? 'var(--s-accent)' : 'rgba(var(--s-fg), 0.14)'}`, background: on ? 'rgba(91,191,191,0.16)' : 'transparent', color: on ? 'var(--s-accent)' : 'var(--s-ink)', fontSize: '0.82rem', fontWeight: 600, cursor: 'pointer' })
const bigBtn = (primary: boolean): React.CSSProperties => ({ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', width: '100%', padding: '14px', borderRadius: '12px', border: primary ? 'none' : '1px solid rgba(var(--s-fg), 0.14)', background: primary ? 'var(--s-accent)' : 'transparent', color: primary ? '#fff' : 'var(--s-ink)', fontSize: '0.92rem', fontWeight: 700, cursor: 'pointer', textDecoration: 'none' })

export default function StudioGrabAndGo() {
  const [reqs, setReqs] = useState<Req[]>([])
  const [loading, setLoading] = useState(true)
  const [view, setView] = useState<'open' | 'closed'>('open')
  const [active, setActive] = useState<Req | null>(null)
  const [pickup, setPickup] = useState('')
  const [pickupDraft, setPickupDraft] = useState('')
  const [editPickup, setEditPickup] = useState(false)
  const [time, setTime] = useState('')
  const [noDay, setNoDay] = useState(false)
  const [busy, setBusy] = useState(false)
  const [asking, setAsking] = useState(false)
  const [err, setErr] = useState('')

  async function load() {
    const r = await fetch('/api/studio/grab-and-go', { cache: 'no-store' })
    const j = await r.json().catch(() => ({}))
    if (r.ok) {
      setReqs(j.requests ?? [])
      setPickup(j.pickupAddress ?? '')
      setPickupDraft(j.pickupAddress ?? '')
      setActive(a => (a ? (j.requests ?? []).find((x: Req) => x.id === a.id) ?? null : null))
    }
    setLoading(false)
  }
  useEffect(() => { load() }, [])

  const list = useMemo(() => reqs.filter(r => (view === 'open' ? r.status !== 'closed' : r.status === 'closed')), [reqs, view])
  const openCount = reqs.filter(r => r.status !== 'closed').length

  function open(r: Req) {
    setActive(r); setTime(r.confirmed_time ?? ''); setNoDay(false); setAsking(false); setErr('')
  }
  function close() { setActive(null); setAsking(false); setErr('') }

  async function savePickup() {
    setBusy(true)
    const r = await fetch('/api/studio/grab-and-go', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pickupAddress: pickupDraft }) })
    setBusy(false)
    if (r.ok) { setPickup(pickupDraft.trim()); setEditPickup(false) } else setErr('Could not save the address. Try again.')
  }

  async function makeEstimate(r: Req) {
    setBusy(true); setErr('')
    const res = await fetch(`/api/studio/grab-and-go/${r.id}/estimate`, { method: 'POST' })
    const j = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok) { setErr(j.error || 'Could not make the estimate. Try again.'); return }
    const next = { ...r, estimate_id: j.id, share_token: j.share_token }
    setReqs(list => list.map(x => (x.id === r.id ? next : x)))
    setActive(next)
  }

  async function patch(r: Req, body: Record<string, unknown>) {
    setBusy(true); setErr('')
    const res = await fetch(`/api/studio/grab-and-go/${r.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    setBusy(false)
    if (!res.ok) { setErr('Could not save. Try again.'); return false }
    await load()
    return true
  }

  function message(r: Req) {
    const hi = `Hi ${firstName(r.client_name)}! This is Monica from Blue Luna Events. Thank you for your Grab & Go order!`
    if (noDay) {
      return `${hi} I'm so sorry, ${dayLabel(r.event_date, true)} is already full for me. Could another day work for you? Just reply with a day or two and I'll make it happen.`
    }
    const where = r.how === 'pickup'
      ? `Your pickup is ${dayLabel(r.event_date, true)} at ${time}${pickup ? ` at ${pickup}` : ''}.`
      : `I'll deliver to ${r.address || 'you'} on ${dayLabel(r.event_date, true)} at ${time}.`
    const link = r.share_token ? ` Here's your order and the 50% deposit that holds your spot: https://bluelunaevents.com/q/${r.share_token}` : ''
    return `${hi} ${where}${link} Can't wait for you to see it! — Monica`
  }

  const ready = active && (noDay || (time && active.share_token && (active.how === 'delivery' || pickup)))

  return (
    <div className="sp-root" style={{ paddingBottom: '120px' }}>
     <div className="sp-grid">
      <div className="sp-list">

      <div style={{ padding: 'calc(env(safe-area-inset-top, 44px) + 24px) 20px 8px' }}>
        <div className="sp-col">
          <p style={{ fontSize: '10px', fontWeight: 800, letterSpacing: '0.22em', color: 'var(--s-accent)', textTransform: 'uppercase', margin: '0 0 4px' }}>Blue Luna Studio</p>
          <h1 style={{ fontSize: '1.3rem', fontWeight: 700, color: 'var(--s-ink)', margin: 0, letterSpacing: '-0.01em' }}>Grab &amp; Go</h1>
        </div>
      </div>

      <div className="sp-col" style={{ padding: '12px 20px 0' }}>
        <div role="tablist" style={{ display: 'flex', background: 'rgba(var(--s-fg), 0.06)', borderRadius: '12px', padding: '3px', marginBottom: '8px' }}>
          {([{ id: 'open', label: 'Open', count: openCount }, { id: 'closed', label: 'Closed', count: reqs.length - openCount }] as const).map(t => {
            const on = view === t.id
            return (
              <button key={t.id} role="tab" aria-selected={on} onClick={() => setView(t.id)}
                style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', padding: '9px 6px', borderRadius: '9px', border: 'none', cursor: 'pointer', background: on ? 'rgba(var(--s-fg), 0.12)' : 'transparent', color: on ? 'var(--s-ink)' : 'rgba(var(--s-fg), 0.5)', fontSize: '0.84rem', fontWeight: 600 }}>
                {t.label}
                <span style={{ minWidth: '20px', padding: '1px 6px', borderRadius: '99px', fontSize: '0.7rem', fontWeight: 700, background: on ? 'rgba(91,191,191,0.22)' : 'rgba(var(--s-fg), 0.08)', color: on ? 'var(--s-accent)' : 'rgba(var(--s-fg), 0.45)' }}>{t.count}</span>
              </button>
            )
          })}
        </div>
        <p style={{ fontSize: '0.7rem', color: 'rgba(var(--s-fg), 0.35)', margin: '0 2px 8px' }}>
          Orders from the Grab &amp; Go page. Pick a time, then text the client from your phone.
        </p>

        {/* Pickup address: only used in her texts, never on the website */}
        <div style={{ ...card, display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
          <MapPin size={16} style={{ color: 'var(--s-accent)', flexShrink: 0 }} />
          {editPickup ? (
            <div style={{ flex: 1, display: 'flex', gap: '8px', minWidth: 0 }}>
              <input value={pickupDraft} onChange={e => setPickupDraft(e.target.value)} placeholder="Street address for pickups"
                style={{ flex: 1, minWidth: 0, fontSize: '16px', padding: '8px 10px', borderRadius: '8px', border: '1px solid rgba(var(--s-fg), 0.15)', background: 'transparent', color: 'var(--s-ink)' }} />
              <button onClick={savePickup} disabled={busy} style={{ ...chip(true), padding: '8px 12px' }}>Save</button>
            </div>
          ) : (
            <button onClick={() => setEditPickup(true)} style={{ flex: 1, minWidth: 0, background: 'none', border: 'none', padding: 0, textAlign: 'left', cursor: 'pointer' }}>
              <span style={{ display: 'block', fontSize: '0.72rem', color: 'rgba(var(--s-fg), 0.45)' }}>Pickup address (only in your texts)</span>
              <span style={{ display: 'block', fontSize: '0.86rem', color: pickup ? 'var(--s-ink)' : 'var(--s-gold)', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{pickup || 'Add your pickup address'}</span>
            </button>
          )}
        </div>

        {loading ? (
          <p style={{ textAlign: 'center', color: 'rgba(var(--s-fg), 0.25)', padding: '60px 0', fontSize: '0.9rem' }}>Loading…</p>
        ) : list.length === 0 ? (
          <p style={{ textAlign: 'center', color: 'rgba(var(--s-fg), 0.3)', padding: '60px 0', fontSize: '0.88rem' }}>{view === 'open' ? 'No Grab & Go orders waiting.' : 'Nothing closed yet.'}</p>
        ) : (
          <div style={{ margin: '0 -20px' }}>
            {list.map((r, i) => {
              const s = STATUS[r.status]
              const what = r.items.map(x => x.label).join(', ')
              return (
                <button key={r.id} onClick={() => open(r)} className={`sp-row${active?.id === r.id ? ' on' : ''}`}
                  style={{ display: 'block', width: '100%', background: 'none', border: 'none', padding: '0 20px', cursor: 'pointer', textAlign: 'left' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '15px 0', borderTop: i === 0 ? 'none' : '1px solid rgba(var(--s-fg), 0.07)' }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', fontSize: '0.98rem', fontWeight: 600, color: 'var(--s-ink)', margin: '0 0 3px' }}>
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.client_name}</span>
                        <span style={{ flexShrink: 0 }}>{money(r.total)}</span>
                      </p>
                      <p style={{ fontSize: '0.78rem', color: 'rgba(var(--s-fg), 0.5)', margin: '0 0 3px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{what}</p>
                      <p style={{ fontSize: '0.76rem', color: 'rgba(var(--s-fg), 0.45)', margin: 0, display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
                        <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: s.color, flexShrink: 0 }} />
                        <span style={{ color: s.color, fontWeight: 600, whiteSpace: 'nowrap' }}>{r.status === 'time_set' && r.confirmed_time ? `${s.label} · ${r.confirmed_time}` : s.label}</span>
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>· {r.how === 'pickup' ? 'Pickup' : 'Delivery'} · {dayLabel(r.event_date)}</span>
                      </p>
                    </div>
                    <ChevronRight size={16} style={{ color: 'rgba(var(--s-fg), 0.2)', flexShrink: 0 }} />
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </div>
      </div>

      {!active && !loading && (
        <div className="sp-empty">
          <ShoppingBag size={30} />
          <p style={{ margin: 0 }}>{list.length ? 'Pick an order on the left to set the time.' : 'New orders show up here.'}</p>
        </div>
      )}
      {active && (
        <div className="sp-sheet">
          <div className="sp-back" onClick={close} />
          <div className="sp-panel">
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '16px' }}>
              <div>
                <p style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--s-ink)', margin: '0 0 2px' }}>{active.client_name}</p>
                <p style={{ fontSize: '0.8rem', color: 'rgba(var(--s-fg), 0.5)', margin: 0 }}>
                  {active.how === 'pickup' ? 'Pickup' : 'Delivery'} · {dayLabel(active.event_date, true)} · {active.time_window}
                </p>
              </div>
              <button onClick={close} aria-label="Close" style={{ background: 'rgba(var(--s-fg), 0.06)', border: 'none', borderRadius: '8px', padding: '8px', cursor: 'pointer', display: 'flex' }}>
                <X size={16} style={{ color: 'rgba(var(--s-fg), 0.5)' }} />
              </button>
            </div>

            <div style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
              <a href={`tel:${active.client_phone.replace(/\D/g, '')}`} style={{ ...bigBtn(false), padding: '11px' }}><Phone size={15} /> Call</a>
              <a href={smsHref(active.client_phone, '')} style={{ ...bigBtn(false), padding: '11px' }}><MessageSquare size={15} /> Text</a>
            </div>
            <p style={{ fontSize: '0.76rem', color: 'rgba(var(--s-fg), 0.5)', margin: '0 0 16px' }}>
              {active.client_phone} · {active.client_email} · Prefers a {active.contact_pref === 'call' ? 'call' : 'text'}
            </p>

            <div style={card}>
              <p style={label}>Their order</p>
              {active.items.map((it, i) => (
                <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', padding: '6px 0', borderTop: i ? '1px solid rgba(var(--s-fg), 0.07)' : 'none' }}>
                  <div style={{ minWidth: 0 }}>
                    <p style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--s-ink)', margin: 0 }}>{it.label}</p>
                    <p style={{ fontSize: '0.76rem', color: 'rgba(var(--s-fg), 0.5)', margin: 0 }}>{it.detail}</p>
                  </div>
                  <span style={{ fontSize: '0.88rem', color: 'var(--s-ink)', flexShrink: 0 }}>{money(it.price)}</span>
                </div>
              ))}
              <div style={{ borderTop: '1px solid rgba(var(--s-fg), 0.12)', marginTop: '6px', paddingTop: '8px', fontSize: '0.82rem', color: 'rgba(var(--s-fg), 0.6)' }}>
                {active.how === 'delivery' && (
                  <p style={{ display: 'flex', justifyContent: 'space-between', margin: '0 0 4px' }}>
                    <span>Delivery{active.delivery_area ? ` · ${active.delivery_area}, about ${active.delivery_miles} mi` : ''}</span>
                    <span style={{ color: active.delivery_fee == null ? 'var(--s-gold)' : undefined }}>{active.delivery_fee == null ? 'You quote it' : money(active.delivery_fee)}</span>
                  </p>
                )}
                {active.rental_deposit > 0 && (
                  <p style={{ display: 'flex', justifyContent: 'space-between', margin: '0 0 4px' }}><span>Rental deposit (refundable)</span><span>{money(active.rental_deposit)}</span></p>
                )}
                <p style={{ display: 'flex', justifyContent: 'space-between', margin: 0, fontWeight: 700, color: 'var(--s-ink)', fontSize: '0.95rem' }}><span>Total</span><span>{money(active.total)}</span></p>
              </div>
              {active.how === 'delivery' && active.address && (
                <p style={{ fontSize: '0.8rem', color: 'rgba(var(--s-fg), 0.6)', margin: '10px 0 0' }}>Deliver to: {active.address}</p>
              )}
              {active.note && (
                <p style={{ fontSize: '0.82rem', color: 'var(--s-ink)', margin: '10px 0 0', fontStyle: 'italic' }}>&ldquo;{active.note}&rdquo;</p>
              )}
            </div>

            {active.status === 'closed' ? (
              <button onClick={() => patch(active, { status: active.confirmed_time ? 'time_set' : 'new' })} disabled={busy} style={bigBtn(false)}>Reopen</button>
            ) : (
              <>
                <div style={card}>
                  <p style={label}>1 · Set the time ({active.time_window.toLowerCase()})</p>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    {(WINDOW_TIMES[active.time_window] ?? []).map(t => (
                      <button key={t} onClick={() => { setTime(t); setNoDay(false); setAsking(false) }} style={chip(!noDay && time === t)}>{t}</button>
                    ))}
                    <button onClick={() => { setNoDay(true); setAsking(false) }} style={chip(noDay)}>That day doesn&apos;t work</button>
                  </div>
                </div>

                {!noDay && (
                  <div style={card}>
                    <p style={label}>2 · The order and deposit link</p>
                    {active.share_token ? (
                      <p style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.84rem', color: 'var(--s-ink)', margin: 0 }}>
                        <Check size={15} style={{ color: 'var(--s-accent)' }} /> Estimate ready.
                        <a href={`/studio/estimates/${active.estimate_id}`} style={{ color: 'var(--s-accent)', fontWeight: 600 }}>Open it</a>
                      </p>
                    ) : (
                      <>
                        <p style={{ fontSize: '0.8rem', color: 'rgba(var(--s-fg), 0.55)', margin: '0 0 10px' }}>Makes an estimate with their items so they can pay the 50% deposit. You can change it before you send.</p>
                        <button onClick={() => makeEstimate(active)} disabled={busy} style={bigBtn(false)}>{busy ? 'Making it…' : 'Make the estimate'}</button>
                      </>
                    )}
                    {active.how === 'pickup' && !pickup && (
                      <p style={{ fontSize: '0.78rem', color: 'var(--s-gold)', margin: '10px 0 0' }}>Add your pickup address at the top first.</p>
                    )}
                  </div>
                )}

                <div style={card}>
                  <p style={label}>{noDay ? '2' : '3'} · Text {firstName(active.client_name)}</p>
                  {ready ? (
                    <div style={{ background: 'var(--s-accent)', color: '#fff', borderRadius: '18px 18px 4px 18px', padding: '11px 14px', fontSize: '0.86rem', lineHeight: 1.45, marginBottom: '12px', wordBreak: 'break-word' }}>{message(active)}</div>
                  ) : (
                    <p style={{ fontSize: '0.8rem', color: 'rgba(var(--s-fg), 0.45)', margin: '0 0 12px' }}>Pick a time{!active.share_token ? ' and make the estimate' : ''} to see the text.</p>
                  )}
                  {!asking ? (
                    <a href={ready ? smsHref(active.client_phone, message(active)) : undefined} onClick={() => { if (ready) setTimeout(() => setAsking(true), 600) }}
                      aria-disabled={!ready} style={{ ...bigBtn(true), opacity: ready ? 1 : 0.4, pointerEvents: ready ? 'auto' : 'none' }}>
                      <MessageSquare size={16} /> Open in Messages
                    </a>
                  ) : (
                    <div>
                      <p style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--s-ink)', margin: '0 0 10px', textAlign: 'center' }}>Did it send to {firstName(active.client_name)}?</p>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button onClick={() => setAsking(false)} style={bigBtn(false)}>Not yet</button>
                        <button disabled={busy} onClick={async () => {
                          const ok = noDay ? await patch(active, { status: 'new' }) : await patch(active, { status: 'time_set', confirmed_time: time })
                          if (ok) setAsking(false)
                        }} style={bigBtn(true)}>Yes, sent</button>
                      </div>
                    </div>
                  )}
                </div>

                {active.status === 'time_set' && (
                  <p style={{ fontSize: '0.8rem', color: 'rgba(var(--s-fg), 0.55)', margin: '0 0 14px', textAlign: 'center' }}>
                    Texted {active.confirmed_time}. Waiting on the deposit; it shows under Estimates when paid.
                  </p>
                )}
                <button onClick={() => patch(active, { status: 'closed' })} disabled={busy} style={{ width: '100%', background: 'none', border: 'none', color: 'rgba(var(--s-fg), 0.4)', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer', padding: '6px' }}>
                  Close this order (done or not happening)
                </button>
              </>
            )}
            {err && <p style={{ color: '#f87171', fontSize: '0.8rem', textAlign: 'center', margin: '10px 0 0' }}>{err}</p>}
          </div>
        </div>
      )}
     </div>

      <StudioNav />
    </div>
  )
}
