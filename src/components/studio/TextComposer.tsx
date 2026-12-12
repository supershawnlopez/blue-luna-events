'use client'

import { useEffect, useMemo, useState } from 'react'
import { X, MessageSquare, Check, Star, PenLine } from 'lucide-react'
import { fillText, reviewLinkText, smsHref } from '@/lib/reviewLinks'

// Monica texts a client from her own phone (Shawn, 2026-12-06): pick a
// message, see exactly what they'll get (her words in a bubble + the photo
// card), tap one big button, Messages opens with it typed. Then one gentle
// "Did it send?" so Studio remembers. No automation, nothing sent by us.
export type TextPerson = { key: string; name: string; greetName?: string; phone: string | null; event: string }
type Template = { id: string; slug: string | null; name: string; body: string; channel?: string; sort_order?: number | null }
type Flag = { review_slug: string | null; review_asked_at: string | null; review_opened_at: string | null; reviewed_at: string | null }

const isReviewTemplate = (t?: Template | null) => !!t?.slug?.startsWith('text_review')

function shortDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

export default function TextComposer({
  person, startWith, queue, onClose, onSent, onFlagChange,
}: {
  person: TextPerson
  startWith?: 'review' | 'any'
  queue?: { index: number; total: number; onSkip: () => void }
  onClose: () => void
  onSent?: () => void
  onFlagChange?: (key: string, flag: Flag) => void
}) {
  const [templates, setTemplates] = useState<Template[]>([])
  const [chosen, setChosen] = useState<string | null>(null)
  const [flag, setFlag] = useState<Flag | null>(null)
  const [draft, setDraft] = useState('')
  const [editing, setEditing] = useState(false)
  const [askConfirm, setAskConfirm] = useState(false)
  const [busy, setBusy] = useState(false)

  // Load her text templates + this person's personal review link.
  useEffect(() => {
    setAskConfirm(false); setEditing(false)
    Promise.all([
      fetch('/api/studio/templates').then(r => r.ok ? r.json() : []),
      fetch('/api/studio/client-flags', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ client_key: person.key, display_name: person.greetName ?? person.name, action: 'ensure' }),
      }).then(r => r.ok ? r.json() : null),
    ]).then(([t, f]) => {
      const texts: Template[] = (Array.isArray(t) ? t : []).filter((x: Template) => x.channel === 'text')
        .sort((a: Template, b: Template) => (a.sort_order ?? 999) - (b.sort_order ?? 999))
      setTemplates(texts)
      setFlag(f)
      if (f) onFlagChange?.(person.key, f)
      const pick = startWith === 'review' ? (texts.find(x => x.slug === 'text_review_thanks') ?? texts.find(isReviewTemplate)) : texts[0]
      setChosen(pick?.id ?? null)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [person.key])

  const template = templates.find(t => t.id === chosen) ?? null
  const filled = useMemo(() => template
    ? fillText(template.body, { name: person.greetName ?? person.name, event: person.event, reviewLink: reviewLinkText(flag?.review_slug) })
    : '', [template, person, flag])

  useEffect(() => { setDraft(filled); setEditing(false) }, [filled])

  async function confirmSent() {
    setBusy(true)
    if (isReviewTemplate(template)) {
      const res = await fetch('/api/studio/client-flags', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ client_key: person.key, display_name: person.name, action: 'asked' }),
      })
      if (res.ok) { const f = await res.json(); setFlag(f); onFlagChange?.(person.key, f) }
    }
    setBusy(false)
    setAskConfirm(false)
    onSent?.()
  }

  async function toggleReviewed() {
    const res = await fetch('/api/studio/client-flags', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ client_key: person.key, display_name: person.name, action: flag?.reviewed_at ? 'unreviewed' : 'reviewed' }),
    })
    if (res.ok) { const f = await res.json(); setFlag(f); onFlagChange?.(person.key, f) }
  }

  const first = (person.greetName ?? person.name).trim().split(/\s+/)[0]
  const status = flag?.reviewed_at ? `Left a review ⭐` :
    flag?.review_asked_at ? `Asked ${shortDate(flag.review_asked_at)}${flag.review_opened_at ? ' · opened the link' : ''}` : null

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 80 }}>
      <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.78)' }} onClick={onClose} />
      <div style={{
        position: 'absolute', bottom: 0, left: 0, right: 0, margin: '0 auto', maxWidth: '560px',
        background: 'var(--s-surface)', borderRadius: '24px 24px 0 0',
        padding: '10px 20px calc(env(safe-area-inset-bottom, 0px) + 24px)',
        maxHeight: '92dvh', overflowY: 'auto', boxSizing: 'border-box',
      }}>
        <div style={{ width: '38px', height: '4px', borderRadius: '2px', background: 'rgba(var(--s-fg), 0.14)', margin: '0 auto 16px' }} />

        {/* Who */}
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '12px', marginBottom: '16px' }}>
          <div style={{ minWidth: 0 }}>
            <p style={{ fontSize: '10px', fontWeight: 800, letterSpacing: '0.2em', color: 'var(--s-accent)', textTransform: 'uppercase', margin: '0 0 4px' }}>
              {queue ? `Review ${queue.index + 1} of ${queue.total}` : 'Text'}
            </p>
            <p style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--s-ink)', margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{person.name}</p>
            {status && <p style={{ fontSize: '0.8rem', color: flag?.reviewed_at ? 'var(--s-gold)' : 'rgba(var(--s-fg), 0.5)', margin: '4px 0 0' }}>{status}</p>}
          </div>
          <button onClick={onClose} aria-label="Close" style={{ flexShrink: 0, width: '36px', height: '36px', borderRadius: '50%', border: 'none', background: 'rgba(var(--s-fg), 0.08)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
            <X size={17} style={{ color: 'rgba(var(--s-fg), 0.6)' }} />
          </button>
        </div>

        {!person.phone ? (
          <p style={{ fontSize: '0.92rem', color: 'rgba(var(--s-fg), 0.6)', lineHeight: 1.6, padding: '20px 0 8px' }}>
            There&apos;s no phone number on file for {first} yet. Add one to their estimate and you&apos;re set.
          </p>
        ) : askConfirm ? (
          // Back from Messages
          <div style={{ textAlign: 'center', padding: '28px 0 8px' }}>
            <div style={{ width: '56px', height: '56px', borderRadius: '50%', background: 'rgba(91,191,191,0.14)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
              <MessageSquare size={24} style={{ color: 'var(--s-accent)' }} />
            </div>
            <p style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--s-ink)', margin: '0 0 6px' }}>Did it send to {first}?</p>
            <p style={{ fontSize: '0.86rem', color: 'rgba(var(--s-fg), 0.5)', margin: '0 0 24px' }}>
              {isReviewTemplate(template) ? 'So Studio remembers you already asked.' : 'Just checking.'}
            </p>
            <button onClick={confirmSent} disabled={busy}
              style={{ width: '100%', minHeight: '54px', borderRadius: '16px', border: 'none', background: '#5BBFBF', color: '#0D0F0F', fontSize: '1rem', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', marginBottom: '10px' }}>
              <Check size={18} /> {queue && queue.index + 1 < queue.total ? 'Yes, sent. Next client' : 'Yes, sent'}
            </button>
            <button onClick={() => setAskConfirm(false)} style={{ background: 'none', border: 'none', color: 'rgba(var(--s-fg), 0.5)', fontSize: '0.88rem', padding: '10px', cursor: 'pointer' }}>
              Not yet, take me back
            </button>
          </div>
        ) : (
          <>
            {/* Which message */}
            <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', scrollbarWidth: 'none', margin: '0 -20px 18px', padding: '0 20px' }}>
              {templates.map(t => {
                const on = t.id === chosen
                return (
                  <button key={t.id} onClick={() => setChosen(t.id)}
                    style={{ flexShrink: 0, padding: '10px 15px', borderRadius: '999px', border: on ? '1.5px solid var(--s-accent)' : '1px solid rgba(var(--s-fg), 0.14)', background: on ? 'rgba(91,191,191,0.14)' : 'transparent', color: on ? 'var(--s-accent)' : 'rgba(var(--s-fg), 0.7)', fontSize: '0.84rem', fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }}>
                    {t.name}
                  </button>
                )
              })}
            </div>

            {/* What they'll see */}
            <p style={{ fontSize: '0.72rem', fontWeight: 700, color: 'rgba(var(--s-fg), 0.35)', textTransform: 'uppercase', letterSpacing: '0.08em', margin: '0 0 10px' }}>What {first} will see</p>
            {editing ? (
              <textarea value={draft} onChange={e => setDraft(e.target.value)} rows={7}
                style={{ width: '100%', boxSizing: 'border-box', background: 'rgba(var(--s-fg), 0.06)', border: '1px solid rgba(91,191,191,0.4)', borderRadius: '16px', padding: '14px', color: 'var(--s-ink)', fontSize: '16px', lineHeight: 1.5, resize: 'vertical', fontFamily: 'inherit', marginBottom: '8px' }} />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '6px', marginBottom: '8px' }}>
                <div style={{ maxWidth: '86%', background: '#5BBFBF', color: '#0D0F0F', padding: '11px 15px', borderRadius: '20px 20px 6px 20px', fontSize: '0.95rem', lineHeight: 1.45, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                  {draft || ' '}
                </div>
                {isReviewTemplate(template) && (
                  // The preview card iMessage shows for the link
                  <div style={{ width: '72%', maxWidth: '300px', borderRadius: '18px', overflow: 'hidden', background: 'var(--s-surface)' }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/images/review-card.jpg" alt="" style={{ width: '100%', display: 'block', aspectRatio: '1200 / 630', objectFit: 'cover' }} />
                    <div style={{ padding: '9px 12px 11px' }}>
                      <p style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--s-ink)', margin: '0 0 2px' }}>Thank you for celebrating with Blue Luna ✨</p>
                      <p style={{ fontSize: '0.7rem', color: 'rgba(var(--s-fg), 0.45)', margin: 0 }}>bluelunaevents.com</p>
                    </div>
                  </div>
                )}
              </div>
            )}
            <button onClick={() => setEditing(e => !e)} style={{ display: 'flex', alignItems: 'center', gap: '6px', marginLeft: 'auto', background: 'none', border: 'none', color: 'rgba(var(--s-fg), 0.5)', fontSize: '0.82rem', padding: '6px 0 18px', cursor: 'pointer' }}>
              <PenLine size={13} /> {editing ? 'Done editing' : 'Change the words'}
            </button>

            {/* Send */}
            {/* Pinned to the bottom so it's always one thumb away, even on the
                smallest iPhone. When she comes back, "Did it send?" is waiting. */}
            <div style={{ position: 'sticky', bottom: 'calc(-1 * (env(safe-area-inset-bottom, 0px) + 24px))', margin: '0 -20px', padding: '14px 20px calc(env(safe-area-inset-bottom, 0px) + 18px)', background: 'linear-gradient(180deg, rgba(22,22,22,0) 0%, #161616 22%)' }}>
            <a href={smsHref(person.phone, draft)} onClick={() => setTimeout(() => setAskConfirm(true), 400)}
              style={{ width: '100%', minHeight: '56px', borderRadius: '16px', background: '#5BBFBF', color: '#0D0F0F', fontSize: '1.02rem', fontWeight: 700, textDecoration: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '9px', boxSizing: 'border-box' }}>
              <MessageSquare size={19} /> Open in Messages
            </a>
            <p style={{ fontSize: '0.76rem', color: 'rgba(var(--s-fg), 0.4)', textAlign: 'center', margin: '10px 0 0' }}>
              It opens with everything typed. You just tap send.
            </p>
            </div>

            <div style={{ display: 'flex', justifyContent: 'center', gap: '18px', marginTop: '14px' }}>
              {queue && (
                <button onClick={queue.onSkip} style={{ background: 'none', border: 'none', color: 'rgba(var(--s-fg), 0.5)', fontSize: '0.86rem', padding: '8px', cursor: 'pointer' }}>Skip for now</button>
              )}
              {isReviewTemplate(template) && (
                <button onClick={toggleReviewed} style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'none', border: 'none', color: flag?.reviewed_at ? 'var(--s-gold)' : 'rgba(var(--s-fg), 0.5)', fontSize: '0.86rem', padding: '8px', cursor: 'pointer' }}>
                  <Star size={14} fill={flag?.reviewed_at ? '#C9A96E' : 'none'} /> {flag?.reviewed_at ? 'Reviewed' : 'Already reviewed?'}
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
