'use client'

import { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import { ChevronLeft, ChevronRight, X, Ban, MapPin } from 'lucide-react'
import StudioNav from '@/components/studio/StudioNav'

type BookingState = 'booked' | 'accepted' | 'sent'
type Booked = { date: string; clientName: string; eventType: string | null; venue: string | null; estimateId: string; state: BookingState; optionCount: number }
type Blocked = { id: string; startDate: string; endDate: string; reason: string | null }

// Calendar dot language (Shawn, 2026-11-17), iPhone-Calendar style:
// solid teal = deposit paid (booked), teal ring = accepted, grey ring = sent,
// gold = blocked by Monica. Only "booked" and "blocked" lock a date publicly.
const TEAL = 'var(--s-accent)'
const GOLD = '#F59E0B'
const STATE_META: Record<BookingState, { label: string; detail: string }> = {
  booked:   { label: 'Booked',   detail: 'Deposit paid' },
  accepted: { label: 'Accepted', detail: 'Waiting on deposit' },
  sent:     { label: 'Sent',     detail: 'Estimate sent' },
}
const STATE_ORDER: BookingState[] = ['booked', 'accepted', 'sent']

function Dot({ kind, size = 6 }: { kind: BookingState | 'blocked'; size?: number }) {
  const style: React.CSSProperties = { width: size, height: size, borderRadius: '50%', boxSizing: 'border-box', flexShrink: 0 }
  if (kind === 'booked') return <span style={{ ...style, background: TEAL }} />
  if (kind === 'blocked') return <span style={{ ...style, background: GOLD }} />
  if (kind === 'accepted') return <span style={{ ...style, border: `1.5px solid ${TEAL}` }} />
  return <span style={{ ...style, border: '1.5px solid rgba(var(--s-fg), 0.4)' }} />
}

const MONTH_NAMES = ['January','February','March','April','May','June','July','August','September','October','November','December']
const WEEKDAY_LABELS = ['S','M','T','W','T','F','S']
const QUICK_RANGES = [
  { label: 'Just this day', days: 0 },
  { label: '+1 day', days: 1 },
  { label: '+2 days', days: 2 },
  { label: '1 week', days: 6 },
]

function toDateOnly(d: Date) { return d.toISOString().slice(0, 10) }
function isPast(dateStr: string, todayStr: string) { return dateStr < todayStr }
function addDays(dateStr: string, days: number) {
  const d = new Date(dateStr + 'T00:00:00')
  d.setDate(d.getDate() + days)
  return toDateOnly(d)
}
function formatShort(dateStr: string) {
  return new Date(dateStr + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
}

export default function StudioSchedule() {
  const [cursor, setCursor] = useState(() => { const d = new Date(); d.setDate(1); return d })
  const [booked, setBooked] = useState<Booked[]>([])
  const [blocked, setBlocked] = useState<Blocked[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedDate, setSelectedDate] = useState<string | null>(null)
  const [blockReason, setBlockReason] = useState('')
  const [blockRangeDays, setBlockRangeDays] = useState(0)
  const [saving, setSaving] = useState(false)
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null)

  const todayStr = toDateOnly(new Date())

  function load() {
    setLoading(true)
    fetch('/api/studio/availability')
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (d) { setBooked(d.booked); setBlocked(d.blocked) } })
      .finally(() => setLoading(false))
  }

  useEffect(() => { load() }, [])

  // Every entry for a date, strongest state first (the API already sorts).
  const bookedByDate = useMemo(() => {
    const m = new Map<string, Booked[]>()
    booked.forEach(b => m.set(b.date, [...(m.get(b.date) ?? []), b]))
    return m
  }, [booked])

  const blockedDateSet = useMemo(() => {
    const set = new Map<string, Blocked>()
    blocked.forEach(b => {
      const cur = new Date(b.startDate + 'T00:00:00')
      const end = new Date(b.endDate + 'T00:00:00')
      while (cur.getTime() <= end.getTime()) {
        set.set(toDateOnly(cur), b)
        cur.setDate(cur.getDate() + 1)
      }
    })
    return set
  }, [blocked])

  const year = cursor.getFullYear()
  const month = cursor.getMonth()
  const firstDayOfWeek = new Date(year, month, 1).getDay()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const cells: (string | null)[] = [
    ...Array(firstDayOfWeek).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => toDateOnly(new Date(year, month, i + 1))),
  ]

  // Whatever month is currently on screen — updates automatically as she
  // pages the calendar, same idea as iOS Calendar's agenda list under the grid.
  const cursorMonthKey = `${year}-${String(month + 1).padStart(2, '0')}`
  const bookingsThisMonth = booked
    .filter(b => b.date.slice(0, 7) === cursorMonthKey)
    .sort((a, b) => a.date.localeCompare(b.date))

  async function submitBlock() {
    if (!selectedDate) return
    setSaving(true)
    const res = await fetch('/api/studio/availability', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ start_date: selectedDate, end_date: addDays(selectedDate, blockRangeDays), reason: blockReason.trim() || null }),
    })
    setSaving(false)
    if (res.ok) {
      setSelectedDate(null); setBlockReason(''); setBlockRangeDays(0)
      load()
    }
  }

  async function removeBlock(id: string) {
    setConfirmRemoveId(null)
    setBlocked(prev => prev.filter(b => b.id !== id))
    await fetch(`/api/studio/availability/${id}`, { method: 'DELETE' })
  }

  return (
    <div className="sp-root" style={{ paddingBottom: '120px' }}>

      <div style={{ padding: 'calc(env(safe-area-inset-top, 44px) + 24px) 24px 16px', borderBottom: '1px solid rgba(var(--s-fg), 0.06)' }}>
        <div className="sp-col">
          <p style={{ fontSize: '10px', fontWeight: 800, letterSpacing: '0.22em', color: 'var(--s-accent)', textTransform: 'uppercase', margin: '0 0 4px' }}>Blue Luna Studio</p>
          <h1 style={{ fontSize: '1.3rem', fontWeight: 700, color: 'var(--s-ink)', margin: 0, letterSpacing: '-0.01em' }}>Schedule</h1>
        </div>
      </div>

      {/* Phone: one column. iPad/computers: calendar left, the month's
          events and blocked dates right (studio.css "Schedule"). */}
      <div className="sp-col sc-grid" style={{ padding: '20px 20px 0' }}>
       <div className="sc-main">

        {/* Month nav */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
          <button onClick={() => setCursor(new Date(year, month - 1, 1))} style={{ background: 'rgba(var(--s-fg), 0.06)', border: 'none', borderRadius: '10px', width: '36px', height: '36px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
            <ChevronLeft size={16} style={{ color: 'var(--s-ink)' }} />
          </button>
          <p style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--s-ink)', margin: 0 }}>{MONTH_NAMES[month]} {year}</p>
          <button onClick={() => setCursor(new Date(year, month + 1, 1))} style={{ background: 'rgba(var(--s-fg), 0.06)', border: 'none', borderRadius: '10px', width: '36px', height: '36px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
            <ChevronRight size={16} style={{ color: 'var(--s-ink)' }} />
          </button>
        </div>

        {/* Legend */}
        <div style={{ display: 'flex', flexWrap: 'wrap', columnGap: '16px', rowGap: '8px', marginBottom: '14px' }}>
          {([['booked', 'Booked'], ['accepted', 'Accepted'], ['sent', 'Sent'], ['blocked', 'Blocked']] as const).map(([kind, label]) => (
            <div key={kind} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Dot kind={kind} size={8} />
              <span style={{ fontSize: '0.72rem', color: 'rgba(var(--s-fg), 0.45)' }}>{label}</span>
            </div>
          ))}
        </div>

        {/* Weekday header */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: '4px', marginBottom: '4px' }}>
          {WEEKDAY_LABELS.map((d, i) => (
            <div key={i} style={{ textAlign: 'center', fontSize: '0.68rem', fontWeight: 700, color: 'rgba(var(--s-fg), 0.25)', padding: '4px 0' }}>{d}</div>
          ))}
        </div>

        {/* Calendar grid */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: '4px', marginBottom: '28px' }}>
          {cells.map((dateStr, i) => {
            if (!dateStr) return <div key={i} />
            const day = Number(dateStr.slice(-2))
            const entries = bookedByDate.get(dateStr) ?? []
            const bookedItem = entries[0]
            const blockedItem = blockedDateSet.get(dateStr)
            const past = isPast(dateStr, todayStr)
            const isToday = dateStr === todayStr
            const isBooked = entries.some(e => e.state === 'booked')
            const dots: (BookingState | 'blocked')[] = [
              ...STATE_ORDER.filter(st => entries.some(e => e.state === st)),
              ...(blockedItem ? ['blocked' as const] : []),
            ]
            // Only a locked date (deposit paid, or blocked) gets a tinted square;
            // everything else is told by the dots alone.
            const bg = isBooked ? 'rgba(91,191,191,0.14)' : blockedItem ? 'rgba(245,158,11,0.10)' : 'rgba(var(--s-fg), 0.03)'
            const border = isToday ? `1.5px solid ${TEAL}` : '1px solid transparent'

            const content = (
              <div className="sc-cell" style={{ background: bg, border, opacity: past ? 0.3 : 1, cursor: past ? 'default' : 'pointer' }}>
                <span className="sc-num" style={{ fontSize: '0.85rem', fontWeight: isToday ? 800 : 600, color: isToday ? TEAL : 'var(--s-ink)', lineHeight: 1 }}>{day}</span>
                <span className="sc-dots" style={{ display: 'flex', gap: '3px', height: '6px', alignItems: 'center' }}>
                  {dots.map(k => <Dot key={k} kind={k} />)}
                </span>
                {/* Wide screens: the names right in the day, like a wall calendar */}
                <span className="sc-names">
                  {entries.slice(0, 2).map(e => (
                    <span key={e.estimateId}><Dot kind={e.state} size={6} />{e.clientName.split(' ')[0]}</span>
                  ))}
                  {entries.length > 2 && <em>+{entries.length - 2} more</em>}
                  {blockedItem && <span><Dot kind="blocked" size={6} />{blockedItem.reason || 'Blocked'}</span>}
                </span>
              </div>
            )

            if (past) return <div key={dateStr}>{content}</div>

            if (bookedItem) {
              return <Link key={dateStr} href={`/studio/estimates/${bookedItem.estimateId}`} style={{ display: 'block' }}>{content}</Link>
            }
            if (blockedItem) {
              return <button key={dateStr} onClick={() => setConfirmRemoveId(blockedItem.id)} style={{ background: 'none', border: 'none', padding: 0, width: '100%' }}>{content}</button>
            }
            return <button key={dateStr} onClick={() => setSelectedDate(dateStr)} style={{ background: 'none', border: 'none', padding: 0, width: '100%' }}>{content}</button>
          })}
        </div>

       </div>
       <div className="sc-side">

        {!loading && bookingsThisMonth.length === 0 && (
          <p style={{ fontSize: '0.8rem', color: 'rgba(var(--s-fg), 0.35)', margin: '0 0 28px' }}>Nothing on the calendar in {MONTH_NAMES[month]} yet.</p>
        )}

        {/* This month's events — mirrors the month on screen, like the agenda
            list under iOS Calendar's grid. Full-width rows, no boxes. */}
        {!loading && bookingsThisMonth.length > 0 && (
          <>
            <p style={{ fontSize: '11px', fontWeight: 700, letterSpacing: '0.15em', color: 'rgba(var(--s-fg), 0.3)', textTransform: 'uppercase', margin: '0 0 4px' }}>
              {MONTH_NAMES[month]}
            </p>
            <div style={{ marginBottom: '28px' }}>
              {bookingsThisMonth.map((b, i) => (
                <Link key={b.estimateId} href={`/studio/estimates/${b.estimateId}`} style={{ display: 'flex', alignItems: 'center', gap: '14px', padding: '14px 0', borderTop: i === 0 ? 'none' : '1px solid rgba(var(--s-fg), 0.07)', textDecoration: 'none' }}>
                  <div style={{ width: '44px', flexShrink: 0, textAlign: 'center' }}>
                    <p style={{ fontSize: '0.62rem', fontWeight: 700, letterSpacing: '0.08em', color: 'rgba(var(--s-fg), 0.4)', textTransform: 'uppercase', margin: 0 }}>
                      {new Date(b.date + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'short' })}
                    </p>
                    <p style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--s-ink)', margin: 0, lineHeight: 1.15 }}>{Number(b.date.slice(-2))}</p>
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--s-ink)', margin: '0 0 3px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{b.clientName}</p>
                    <p style={{ fontSize: '0.76rem', color: 'rgba(var(--s-fg), 0.45)', margin: 0, display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Dot kind={b.state} size={7} />
                      <span style={{ whiteSpace: 'nowrap' }}>{STATE_META[b.state].label}{b.optionCount > 1 ? ` · ${b.optionCount} estimates` : ''}</span>
                    </p>
                    {b.venue && (
                      <p style={{ fontSize: '0.74rem', color: 'rgba(var(--s-fg), 0.35)', margin: '3px 0 0', display: 'flex', alignItems: 'center', gap: '4px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        <MapPin size={11} style={{ flexShrink: 0 }} /> <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{b.venue}</span>
                      </p>
                    )}
                  </div>
                  <ChevronRight size={16} style={{ color: 'rgba(var(--s-fg), 0.2)', flexShrink: 0 }} />
                </Link>
              ))}
            </div>
          </>
        )}

        {/* Upcoming blocks list */}
        {!loading && blocked.length > 0 && (
          <>
            <p style={{ fontSize: '11px', fontWeight: 700, letterSpacing: '0.15em', color: 'rgba(var(--s-fg), 0.3)', textTransform: 'uppercase', margin: '0 0 4px' }}>Blocked Dates</p>
            <div>
              {blocked.map((b, i) => (
                <div key={b.id} style={{ display: 'flex', alignItems: 'center', gap: '14px', padding: '12px 0', borderTop: i === 0 ? 'none' : '1px solid rgba(var(--s-fg), 0.07)' }}>
                  <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: 'rgba(245,158,11,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Ban size={16} color="#F59E0B" />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ fontSize: '0.86rem', fontWeight: 600, color: 'var(--s-ink)', margin: '0 0 2px' }}>
                      {b.startDate === b.endDate ? formatShort(b.startDate) : `${formatShort(b.startDate)} → ${formatShort(b.endDate)}`}
                    </p>
                    <p style={{ fontSize: '0.74rem', color: 'rgba(var(--s-fg), 0.4)', margin: 0 }}>{b.reason || 'Unavailable'}</p>
                  </div>
                  <button onClick={() => setConfirmRemoveId(b.id)} style={{ background: 'rgba(var(--s-fg), 0.06)', border: 'none', borderRadius: '8px', padding: '8px', cursor: 'pointer', display: 'flex' }}>
                    <X size={14} style={{ color: 'rgba(var(--s-fg), 0.5)' }} />
                  </button>
                </div>
              ))}
            </div>
          </>
        )}
       </div>
      </div>

      {/* Block-a-date sheet */}
      {selectedDate && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 60 }}>
          <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.8)' }} onClick={() => { setSelectedDate(null); setBlockReason(''); setBlockRangeDays(0) }} />
          <div className="sp-modal" style={{ padding: '20px 20px calc(env(safe-area-inset-bottom, 0px) + 32px)' }}>
            <div style={{ width: '36px', height: '4px', background: 'rgba(var(--s-fg), 0.12)', borderRadius: '2px', margin: '0 auto 20px' }} />
            <p style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--s-ink)', textAlign: 'center', margin: '0 0 6px' }}>Block this date?</p>
            <p style={{ fontSize: '0.8rem', color: 'rgba(var(--s-fg), 0.4)', textAlign: 'center', margin: '0 0 20px' }}>
              {selectedDate && formatShort(selectedDate)}{blockRangeDays > 0 && selectedDate ? ` → ${formatShort(addDays(selectedDate, blockRangeDays))}` : ''}
            </p>

            <label style={{ fontSize: '0.72rem', fontWeight: 700, color: 'rgba(var(--s-fg), 0.4)', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'block', marginBottom: '8px' }}>
              How many days?
            </label>
            <div style={{ display: 'flex', gap: '8px', marginBottom: '18px' }}>
              {QUICK_RANGES.map(r => {
                const active = blockRangeDays === r.days
                return (
                  <button key={r.days} onClick={() => setBlockRangeDays(r.days)}
                    style={{ flex: 1, padding: '11px 4px', borderRadius: '10px', border: active ? '1.5px solid var(--s-accent)' : '1px solid rgba(var(--s-fg), 0.1)', background: active ? 'rgba(91,191,191,0.12)' : 'rgba(var(--s-fg), 0.04)', color: active ? 'var(--s-accent)' : 'rgba(var(--s-fg), 0.5)', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer' }}>
                    {r.label}
                  </button>
                )
              })}
            </div>

            <label style={{ fontSize: '0.72rem', fontWeight: 700, color: 'rgba(var(--s-fg), 0.4)', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'block', marginBottom: '8px' }}>
              Reason (optional)
            </label>
            <input
              placeholder="e.g. Personal day, already booked elsewhere"
              value={blockReason}
              onChange={e => setBlockReason(e.target.value)}
              style={{ width: '100%', background: 'rgba(var(--s-fg), 0.05)', border: '1px solid rgba(var(--s-fg), 0.1)', borderRadius: '10px', padding: '12px 14px', color: 'var(--s-ink)', fontSize: '0.85rem', marginBottom: '20px', boxSizing: 'border-box' }}
            />

            <div style={{ display: 'flex', gap: '12px' }}>
              <button onClick={() => { setSelectedDate(null); setBlockReason(''); setBlockRangeDays(0) }} style={{ flex: 1, padding: '15px 0', borderRadius: '12px', border: '1px solid rgba(var(--s-fg), 0.12)', background: 'transparent', color: 'var(--s-ink)', fontSize: '0.9rem', fontWeight: 600, cursor: 'pointer' }}>
                Cancel
              </button>
              <button onClick={submitBlock} disabled={saving} style={{ flex: 1, padding: '15px 0', borderRadius: '12px', border: 'none', background: '#5BBFBF', color: '#0D0F0F', fontSize: '0.9rem', fontWeight: 700, cursor: saving ? 'default' : 'pointer', opacity: saving ? 0.6 : 1 }}>
                {saving ? 'Saving…' : 'Block Date'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Remove-block confirm */}
      {confirmRemoveId && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 60 }}>
          <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.8)' }} onClick={() => setConfirmRemoveId(null)} />
          <div className="sp-modal" style={{ padding: '28px 24px calc(env(safe-area-inset-bottom, 0px) + 32px)' }}>
            <p style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--s-ink)', textAlign: 'center', margin: '0 0 24px' }}>Remove this block? The date opens back up.</p>
            <div style={{ display: 'flex', gap: '12px' }}>
              <button onClick={() => setConfirmRemoveId(null)} style={{ flex: 1, padding: '15px 0', borderRadius: '12px', border: '1px solid rgba(var(--s-fg), 0.12)', background: 'transparent', color: 'var(--s-ink)', fontSize: '0.9rem', fontWeight: 600, cursor: 'pointer' }}>Cancel</button>
              <button onClick={() => removeBlock(confirmRemoveId)} style={{ flex: 1, padding: '15px 0', borderRadius: '12px', border: 'none', background: '#F59E0B', color: '#0D0F0F', fontSize: '0.9rem', fontWeight: 700, cursor: 'pointer' }}>Remove</button>
            </div>
          </div>
        </div>
      )}

      <StudioNav />
    </div>
  )
}
