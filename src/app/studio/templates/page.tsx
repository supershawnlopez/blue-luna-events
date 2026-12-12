'use client'

import { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import { ChevronLeft, Plus, Send, Copy, X, Check } from 'lucide-react'
import SwipeRow from '@/components/studio/SwipeRow'

type Template = {
  id: string; name: string; subject: string; body: string; updated_at: string
  // Starter emails (src/lib/starterTemplates.ts) carry these:
  slug?: string | null
  category?: 'not_booked' | 'client' | 'stay_in_touch' | 'text' | null
  channel?: 'email' | 'text'
  send_when?: string | null
  status?: 'draft' | 'approved' | 'off'
  sort_order?: number | null
}

// Any fill-in besides {{name}} means the automatic sender handles it.
const isAutomatic = (t: Template) => /\{\{\s*(?!name\s*\}\})[a-z_]+\s*\}\}/i.test(`${t.subject} ${t.body}`) || !!t.slug

const SECTIONS: { id: Template['category'] | 'own'; title: string; note: string }[] = [
  { id: 'not_booked', title: "Haven't booked yet", note: 'Gentle follow-ups after an estimate.' },
  { id: 'client', title: 'Clients', note: 'From the deposit to the thank-you.' },
  { id: 'stay_in_touch', title: 'Staying in touch', note: 'Birthdays, first birthdays, anniversaries and seasons, so they remember Blue Luna.' },
  { id: 'text', title: 'Texts', note: 'Sent from your own phone. Open any client and tap Text or Ask for a review.' },
  { id: 'own', title: 'Your own emails', note: 'Send these to anyone, anytime.' },
]
type Contact = { id: string; name: string; email: string | null; unsubscribed: boolean }

const EMPTY = { name: '', subject: '', body: '' }

export default function StudioTemplates() {
  const [templates, setTemplates] = useState<Template[]>([])
  const [contacts, setContacts] = useState<Contact[]>([])
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState<Template | null>(null)
  const [creating, setCreating] = useState(false)
  const [form, setForm] = useState(EMPTY)
  const [saving, setSaving] = useState(false)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [openRowId, setOpenRowId] = useState<string | null>(null)
  const [statusSaving, setStatusSaving] = useState(false)
  const [sendTemplate, setSendTemplate] = useState<Template | null>(null)
  const [selectedContacts, setSelectedContacts] = useState<Set<string>>(new Set())
  const [sending, setSending] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  function load() {
    setLoading(true)
    Promise.all([
      fetch('/api/studio/templates').then(r => r.ok ? r.json() : []),
      fetch('/api/studio/contacts').then(r => r.ok ? r.json() : []),
    ]).then(([t, c]) => {
      setTemplates(Array.isArray(t) ? t : [])
      setContacts(Array.isArray(c) ? c : [])
      setLoading(false)
    }).catch(() => setLoading(false))
  }

  useEffect(() => { load() }, [])

  function showToast(msg: string) {
    setToast(msg)
    setTimeout(() => setToast(null), 4000)
  }

  const emailable = useMemo(() => contacts.filter(c => c.email && !c.unsubscribed), [contacts])

  function openCreate() {
    setForm(EMPTY)
    setCreating(true)
  }

  function openEdit(t: Template) {
    setForm({ name: t.name, subject: t.subject, body: t.body })
    setEditing(t)
  }

  // Approve a draft (or turn an approved one off / back on). Nothing in
  // Draft or Off is ever sent.
  async function setStatus(t: Template, status: 'approved' | 'off' | 'draft') {
    setStatusSaving(true)
    const res = await fetch(`/api/studio/templates/${t.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...(editing && editing.id === t.id ? form : {}), status }),
    })
    setStatusSaving(false)
    if (res.ok) {
      setEditing(null)
      load()
    }
  }

  async function handleSave() {
    if (!form.name.trim() || !form.subject.trim() || !form.body.trim()) return
    setSaving(true)
    if (editing) {
      await fetch(`/api/studio/templates/${editing.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
    } else {
      await fetch('/api/studio/templates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
    }
    setSaving(false)
    setEditing(null)
    setCreating(false)
    load()
  }

  async function handleDuplicate(t: Template) {
    await fetch('/api/studio/templates', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: `${t.name} (Copy)`, subject: t.subject, body: t.body }),
    })
    load()
  }

  async function handleDelete(id: string) {
    setConfirmDeleteId(null)
    setEditing(null)
    setTemplates(prev => prev.filter(t => t.id !== id))
    await fetch(`/api/studio/templates/${id}`, { method: 'DELETE' })
  }

  function openSend(t: Template) {
    setSendTemplate(t)
    setSelectedContacts(new Set(emailable.map(c => c.id)))
  }

  function toggleContact(id: string) {
    setSelectedContacts(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  async function handleSend() {
    if (!sendTemplate || selectedContacts.size === 0) return
    setSending(true)
    const res = await fetch('/api/studio/campaigns/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ template_id: sendTemplate.id, contact_ids: Array.from(selectedContacts) }),
    })
    setSending(false)
    setSendTemplate(null)
    if (res.ok) {
      const data = await res.json()
      showToast(`Sent to ${data.sent}${data.failed ? `, ${data.failed} failed` : ''}${data.skipped ? `, ${data.skipped} skipped (unsubscribed/no email)` : ''}.`)
    } else {
      showToast('Something went wrong sending this campaign.')
    }
  }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--s-bg)', paddingBottom: '60px' }}>

      <div style={{ padding: 'calc(env(safe-area-inset-top, 44px) + 24px) 20px 8px' }}>
        <div style={{ maxWidth: '600px', margin: '0 auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <Link href="/studio/contacts" style={{ background: 'rgba(var(--s-fg), 0.06)', border: '1px solid rgba(var(--s-fg), 0.1)', borderRadius: '10px', padding: '8px', display: 'flex', color: 'rgba(var(--s-fg), 0.6)', textDecoration: 'none' }}>
              <ChevronLeft size={18} />
            </Link>
            <div>
              <p style={{ fontSize: '10px', fontWeight: 800, letterSpacing: '0.22em', color: 'var(--s-accent)', textTransform: 'uppercase', margin: '0 0 2px' }}>Blue Luna Studio</p>
              <h1 style={{ fontSize: '1.3rem', fontWeight: 700, color: 'var(--s-ink)', margin: 0 }}>Email Templates</h1>
            </div>
          </div>
          <button onClick={openCreate} style={{ display: 'flex', alignItems: 'center', gap: '6px', background: '#5BBFBF', border: 'none', borderRadius: '10px', padding: '9px 14px', color: '#0D0F0F', fontSize: '0.8rem', fontWeight: 700, cursor: 'pointer' }}>
            <Plus size={14} /> New
          </button>
        </div>
      </div>

      <div style={{ maxWidth: '600px', margin: '0 auto', padding: '8px 20px 0' }}>
        {loading ? (
          <p style={{ textAlign: 'center', color: 'rgba(var(--s-fg), 0.2)', padding: '60px 0', fontSize: '0.9rem' }}>Loading…</p>
        ) : templates.length === 0 ? (
          <p style={{ textAlign: 'center', color: 'rgba(var(--s-fg), 0.25)', padding: '60px 0', fontSize: '0.88rem' }}>No templates yet — create one to start sending campaigns.</p>
        ) : (
          // Grouped by when each email goes out. Full-width rows
          // (DESIGN_DECISIONS "STUDIO LISTS"); swipe left to delete (asks first).
          <>
            {SECTIONS.map(section => {
              const list = templates
                .filter(t => (section.id === 'own' ? !t.category : t.category === section.id))
                .sort((a, b) => (a.sort_order ?? 999) - (b.sort_order ?? 999))
              if (!list.length) return null
              return (
                <div key={section.id ?? 'own'} style={{ marginBottom: '22px' }}>
                  <p style={{ fontSize: '11px', fontWeight: 700, letterSpacing: '0.12em', color: 'rgba(var(--s-fg), 0.35)', textTransform: 'uppercase', margin: '0 0 2px' }}>{section.title}</p>
                  <p style={{ fontSize: '0.74rem', color: 'rgba(var(--s-fg), 0.3)', margin: '0 0 4px' }}>{section.note}</p>
                  <div style={{ margin: '0 -20px' }}>
                    {list.map((t, i) => {
                      const auto = isAutomatic(t)
                      return (
                        <SwipeRow
                          key={t.id}
                          actionLabel="Delete"
                          onAction={() => { setOpenRowId(null); setConfirmDeleteId(t.id) }}
                          open={openRowId === t.id}
                          onOpenChange={o => setOpenRowId(o ? t.id : null)}
                        >
                          <div style={{ padding: '0 20px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '14px 0', borderTop: i === 0 ? 'none' : '1px solid rgba(var(--s-fg), 0.07)' }}>
                              <button onClick={() => openEdit(t)} style={{ flex: 1, minWidth: 0, background: 'none', border: 'none', padding: 0, textAlign: 'left', cursor: 'pointer' }}>
                                <p style={{ fontSize: '0.98rem', fontWeight: 600, color: 'var(--s-ink)', margin: '0 0 4px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.name}</p>
                                <p style={{ fontSize: '0.76rem', color: 'rgba(var(--s-fg), 0.45)', margin: 0, display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
                                  {t.status === 'draft' && <span style={{ color: 'var(--s-gold)', fontWeight: 700, flexShrink: 0 }}>Draft ·</span>}
                                  {t.status === 'off' && <span style={{ color: 'rgba(var(--s-fg), 0.4)', fontWeight: 700, flexShrink: 0 }}>Off ·</span>}
                                  {t.status === 'approved' && auto && <span style={{ color: 'var(--s-accent)', fontWeight: 700, flexShrink: 0 }}>On ·</span>}
                                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.send_when || t.subject}</span>
                                </p>
                              </button>
                              {!auto && (
                                <>
                                  <button onClick={() => handleDuplicate(t)} aria-label="Duplicate template" style={{ flexShrink: 0, background: 'none', border: 'none', padding: '8px', color: 'rgba(var(--s-fg), 0.4)', cursor: 'pointer', display: 'flex' }}>
                                    <Copy size={16} />
                                  </button>
                                  <button onClick={() => openSend(t)} style={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: '5px', background: 'rgba(91,191,191,0.12)', border: 'none', borderRadius: '99px', padding: '8px 14px', color: 'var(--s-accent)', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer' }}>
                                    <Send size={13} /> Send
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        </SwipeRow>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </>
        )}
      </div>

      {/* Create/Edit sheet */}
      {(creating || editing) && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 60 }}>
          <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.8)' }} onClick={() => { setCreating(false); setEditing(null) }} />
          <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, background: 'var(--s-surface)', borderRadius: '24px 24px 0 0', padding: '20px 20px calc(env(safe-area-inset-bottom, 0px) + 32px)', maxHeight: '88vh', overflowY: 'auto' }}>
            <p style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--s-ink)', margin: '0 0 6px' }}>{editing ? editing.name : 'New Template'}</p>
            {editing?.send_when && (
              <p style={{ fontSize: '0.8rem', color: 'rgba(var(--s-fg), 0.5)', margin: '0 0 6px' }}>Sends: {editing.send_when}</p>
            )}
            {editing?.status === 'draft' && (
              <p style={{ fontSize: '0.78rem', color: 'var(--s-gold)', margin: '0 0 6px' }}>Draft. Read it over, change anything, then tap Approve. It never sends while it&apos;s a draft.</p>
            )}
            {editing && isAutomatic(editing) && (
              <p style={{ fontSize: '0.72rem', color: 'rgba(var(--s-fg), 0.35)', margin: '0 0 16px', lineHeight: 1.5 }}>
                {editing.channel === 'text'
                  ? <>Words in {'{{ }}'} fill in by themselves: {'{{name}}'} their first name, {'{{event}}'} their party, {'{{review_link}}'} their personal review link, {'{{share_link}}'} your inquiry form. You&apos;ll see the finished text before it sends.</>
                  : <>Words in {'{{ }}'} fill in by themselves: {'{{name}}'} their first name, {'{{honoree}}'} who it was for, {'{{event}}'} the party, {'{{date}}'} the date, {'{{link}}'} their estimate. If we don&apos;t know who it was for, it uses general wording.</>}
              </p>
            )}
            {!editing?.send_when && <div style={{ height: '14px' }} />}

            <label style={{ fontSize: '0.72rem', fontWeight: 700, color: 'rgba(var(--s-fg), 0.4)', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'block', marginBottom: '6px' }}>Template Name (just for you)</label>
            <input placeholder="Spring Promo 2027" value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
              style={{ width: '100%', background: 'rgba(var(--s-fg), 0.05)', border: '1px solid rgba(var(--s-fg), 0.1)', borderRadius: '10px', padding: '12px 14px', color: 'var(--s-ink)', fontSize: '0.85rem', boxSizing: 'border-box', marginBottom: '14px' }} />

            {editing?.channel !== 'text' && (<>
            <label style={{ fontSize: '0.72rem', fontWeight: 700, color: 'rgba(var(--s-fg), 0.4)', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'block', marginBottom: '6px' }}>Subject Line</label>
            <input placeholder="Spring is here — book your event 🌸" value={form.subject} onChange={e => setForm(p => ({ ...p, subject: e.target.value }))}
              style={{ width: '100%', background: 'rgba(var(--s-fg), 0.05)', border: '1px solid rgba(var(--s-fg), 0.1)', borderRadius: '10px', padding: '12px 14px', color: 'var(--s-ink)', fontSize: '0.85rem', boxSizing: 'border-box', marginBottom: '14px' }} />
            </>)}

            <label style={{ fontSize: '0.72rem', fontWeight: 700, color: 'rgba(var(--s-fg), 0.4)', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'block', marginBottom: '6px' }}>Message</label>
            <textarea
              placeholder={'Hi {{name}},\n\nSpring is one of our busiest seasons — if you\'re planning something, let\'s talk before dates fill up!'}
              value={form.body}
              onChange={e => setForm(p => ({ ...p, body: e.target.value }))}
              rows={6}
              style={{ width: '100%', background: 'rgba(var(--s-fg), 0.05)', border: '1px solid rgba(var(--s-fg), 0.1)', borderRadius: '10px', padding: '12px 14px', color: 'var(--s-ink)', fontSize: '0.85rem', boxSizing: 'border-box', marginBottom: '8px', resize: 'vertical', fontFamily: 'inherit', lineHeight: 1.5 }}
            />
            {!(editing && isAutomatic(editing)) && (
              <p style={{ fontSize: '0.7rem', color: 'rgba(var(--s-fg), 0.3)', margin: '0 0 20px' }}>Use <code>{'{{name}}'}</code> anywhere you want the client's first name.</p>
            )}

            <div style={{ display: 'flex', gap: '12px' }}>
              <button onClick={() => { setCreating(false); setEditing(null) }} style={{ flex: 1, padding: '15px 0', borderRadius: '12px', border: '1px solid rgba(var(--s-fg), 0.12)', background: 'transparent', color: 'var(--s-ink)', fontSize: '0.9rem', fontWeight: 600, cursor: 'pointer' }}>Cancel</button>
              <button onClick={handleSave} disabled={saving || !form.name.trim() || !form.subject.trim() || !form.body.trim()} style={{ flex: 1, padding: '15px 0', borderRadius: '12px', border: 'none', background: '#5BBFBF', color: '#0D0F0F', fontSize: '0.9rem', fontWeight: 700, cursor: 'pointer', opacity: saving || !form.name.trim() || !form.subject.trim() || !form.body.trim() ? 0.5 : 1 }}>
                {saving ? 'Saving…' : 'Save Template'}
              </button>
            </div>
            {editing?.slug && (
              <div style={{ marginTop: '12px' }}>
                {editing.status !== 'approved' ? (
                  <button onClick={() => setStatus(editing, 'approved')} disabled={statusSaving}
                    style={{ width: '100%', padding: '15px 0', borderRadius: '12px', border: 'none', background: '#C9A96E', color: '#0D0F0F', fontSize: '0.9rem', fontWeight: 700, cursor: 'pointer', opacity: statusSaving ? 0.6 : 1 }}>
                    {statusSaving ? 'Saving…' : editing.status === 'off' ? 'Turn back on' : 'Looks good — Approve'}
                  </button>
                ) : (
                  <button onClick={() => setStatus(editing, 'off')} disabled={statusSaving}
                    style={{ width: '100%', padding: '13px 0', borderRadius: '12px', border: '1px solid rgba(var(--s-fg), 0.12)', background: 'transparent', color: 'rgba(var(--s-fg), 0.6)', fontSize: '0.85rem', fontWeight: 600, cursor: 'pointer' }}>
                    {editing.channel === 'text' ? 'Turn this text off' : 'Turn this email off'}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Send campaign sheet */}
      {sendTemplate && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 60 }}>
          <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.8)' }} onClick={() => setSendTemplate(null)} />
          <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, background: 'var(--s-surface)', borderRadius: '24px 24px 0 0', padding: '20px 20px calc(env(safe-area-inset-bottom, 0px) + 32px)', maxHeight: '85vh', display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
              <p style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--s-ink)', margin: 0 }}>Send &ldquo;{sendTemplate.name}&rdquo;</p>
              <button onClick={() => setSendTemplate(null)} style={{ background: 'rgba(var(--s-fg), 0.06)', border: 'none', borderRadius: '8px', padding: '8px', cursor: 'pointer', display: 'flex' }}>
                <X size={16} style={{ color: 'rgba(var(--s-fg), 0.5)' }} />
              </button>
            </div>
            <p style={{ fontSize: '0.78rem', color: 'rgba(var(--s-fg), 0.4)', margin: '0 0 16px' }}>
              {emailable.length} contact{emailable.length === 1 ? '' : 's'} can receive email (unsubscribed or missing-email contacts are hidden here).
            </p>

            <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '16px' }}>
              {emailable.map(c => {
                const checked = selectedContacts.has(c.id)
                return (
                  <button key={c.id} onClick={() => toggleContact(c.id)}
                    style={{ display: 'flex', alignItems: 'center', gap: '12px', background: checked ? 'rgba(91,191,191,0.08)' : 'rgba(var(--s-fg), 0.03)', border: checked ? '1px solid rgba(91,191,191,0.3)' : '1px solid rgba(var(--s-fg), 0.06)', borderRadius: '10px', padding: '11px 14px', cursor: 'pointer', textAlign: 'left' }}>
                    <div style={{ width: '20px', height: '20px', borderRadius: '6px', flexShrink: 0, background: checked ? '#5BBFBF' : 'rgba(var(--s-fg), 0.08)', border: checked ? 'none' : '1.5px solid rgba(var(--s-fg), 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      {checked && <Check size={12} color="#0D0F0F" />}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--s-ink)', margin: 0 }}>{c.name}</p>
                      <p style={{ fontSize: '0.7rem', color: 'rgba(var(--s-fg), 0.35)', margin: 0 }}>{c.email}</p>
                    </div>
                  </button>
                )
              })}
            </div>

            <button onClick={handleSend} disabled={sending || selectedContacts.size === 0}
              style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', background: '#5BBFBF', border: 'none', borderRadius: '12px', padding: '15px', color: '#0D0F0F', fontWeight: 700, fontSize: '0.9rem', cursor: 'pointer', opacity: sending || selectedContacts.size === 0 ? 0.5 : 1 }}>
              <Send size={15} /> {sending ? 'Sending…' : `Send to ${selectedContacts.size}`}
            </button>
          </div>
        </div>
      )}

      {/* Delete confirm */}
      {confirmDeleteId && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 70 }}>
          <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.8)' }} onClick={() => setConfirmDeleteId(null)} />
          <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, background: 'var(--s-surface)', borderRadius: '24px 24px 0 0', padding: '28px 24px calc(env(safe-area-inset-bottom, 0px) + 32px)' }}>
            <p style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--s-ink)', textAlign: 'center', margin: '0 0 24px' }}>Delete this template?</p>
            <div style={{ display: 'flex', gap: '12px' }}>
              <button onClick={() => setConfirmDeleteId(null)} style={{ flex: 1, padding: '15px 0', borderRadius: '12px', border: '1px solid rgba(var(--s-fg), 0.12)', background: 'transparent', color: 'var(--s-ink)', fontSize: '0.9rem', fontWeight: 600, cursor: 'pointer' }}>Cancel</button>
              <button onClick={() => handleDelete(confirmDeleteId)} style={{ flex: 1, padding: '15px 0', borderRadius: '12px', border: 'none', background: '#EF4444', color: 'white', fontSize: '0.9rem', fontWeight: 700, cursor: 'pointer' }}>Delete</button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div style={{ position: 'fixed', top: '72px', left: '50%', transform: 'translateX(-50%)', zIndex: 80, maxWidth: '340px', width: 'calc(100% - 40px)' }}>
          <div style={{ background: 'var(--s-surface)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: '12px', padding: '12px 16px', display: 'flex', alignItems: 'center', gap: '10px', boxShadow: '0 8px 32px rgba(0,0,0,0.4)' }}>
            <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#5BBFBF', flexShrink: 0 }} />
            <p style={{ fontSize: '0.82rem', color: 'rgba(var(--s-fg), 0.85)', margin: 0, lineHeight: 1.4 }}>{toast}</p>
          </div>
        </div>
      )}
    </div>
  )
}
