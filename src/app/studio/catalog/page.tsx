'use client'

// Price List library (step 5, approved order 2026-12-12). Every item belongs
// to a part of the estimate (Your Décor, Sourced for You, Planning, Delivery),
// can have a photo from My Work and sizes with their own prices, and carries a
// private cost + vendor that clients never see. The estimate's "Add to …"
// sheet shows the items of that section.

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ChevronLeft, Plus, Search, X, Image as ImageIcon, Balloon, ShoppingBag, Clock, Truck, Trash2 } from 'lucide-react'
import StudioNav from '@/components/studio/StudioNav'
import { CATALOG_UNITS } from '@/lib/config'
import { ESTIMATE_SECTIONS, SECTION_STYLE, STUDIO_SECTION_NAMES, type EstimateSection } from '@/lib/estimateBalance'
import { priceLine, type CatalogItem } from '@/lib/catalog'
import './catalog.css'

const SECTION_ICONS = { decor: Balloon, sourced: ShoppingBag, planning: Clock, delivery: Truck } as const
const SEC_VAR: Record<EstimateSection, string> = { decor: 'var(--ew-teal)', sourced: 'var(--ew-gold)', planning: 'var(--ew-rose)', delivery: 'var(--ew-sage)' }

type Media = { id: string; url: string; thumbnail_url?: string | null; type: string }
type Form = {
  label: string; description: string; section: EstimateSection
  pricing_type: 'flat' | 'per_unit'; unit: string; price: string
  sizes: { label: string; price: string }[]
  photo_url: string | null; cost: string; vendor: string; show_on_website: boolean
}
const EMPTY: Form = { label: '', description: '', section: 'decor', pricing_type: 'flat', unit: CATALOG_UNITS[0], price: '', sizes: [], photo_url: null, cost: '', vendor: '', show_on_website: false }

function fmt(n: number) {
  const whole = Number.isInteger(Math.round(n * 100) / 100)
  return `$${n.toLocaleString('en-US', whole ? { maximumFractionDigits: 0 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

export default function StudioCatalog() {
  const [items, setItems] = useState<CatalogItem[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<EstimateSection | 'all'>('all')
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<CatalogItem | 'new' | null>(null)
  const [form, setForm] = useState<Form>(EMPTY)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [askRemove, setAskRemove] = useState(false)
  const [picker, setPicker] = useState<Media[] | null>(null)

  function load() {
    setLoading(true)
    fetch('/api/studio/catalog')
      .then(r => (r.ok ? r.json() : []))
      .then(d => setItems(Array.isArray(d) ? d : []))
      .finally(() => setLoading(false))
  }
  useEffect(() => { load() }, [])

  function open(item: CatalogItem | 'new', section?: EstimateSection) {
    setError(null)
    setAskRemove(false)
    setEditing(item)
    if (item === 'new') { setForm({ ...EMPTY, section: section ?? (filter === 'all' ? 'decor' : filter) }); return }
    setForm({
      label: item.label, description: item.description ?? '', section: item.section ?? 'decor',
      pricing_type: item.pricing_type, unit: item.unit ?? CATALOG_UNITS[0], price: String(item.price),
      sizes: (item.options ?? []).map(o => ({ label: o.label, price: String(o.price) })),
      photo_url: item.photo_url ?? null, cost: item.cost != null ? String(item.cost) : '', vendor: item.vendor ?? '',
      show_on_website: !!item.show_on_website,
    })
  }

  async function openPicker() {
    setPicker([])
    const r = await fetch('/api/studio/media')
    const d = r.ok ? await r.json() : []
    const list: Media[] = Array.isArray(d) ? d : d.media ?? []
    setPicker(list.filter(m => m.type !== 'video' || m.thumbnail_url))
  }

  async function save() {
    const sizes = form.sizes.filter(s => s.label.trim() || s.price)
    const body = {
      label: form.label.trim(),
      description: form.description.trim() || null,
      section: form.section,
      pricing_type: sizes.length ? 'flat' : form.pricing_type,
      unit: !sizes.length && form.pricing_type === 'per_unit' ? form.unit : null,
      price: parseFloat(form.price),
      options: sizes.map(s => ({ label: s.label.trim(), price: parseFloat(s.price) })),
      photo_url: form.photo_url,
      cost: form.cost === '' ? null : parseFloat(form.cost),
      vendor: form.vendor.trim() || null,
      show_on_website: form.show_on_website,
    }
    if (!body.label) { setError('Give it a name.'); return }
    if (!sizes.length && !(body.price > 0)) { setError('Add a price, or add sizes with their prices.'); return }
    setSaving(true)
    setError(null)
    const res = editing === 'new'
      ? await fetch('/api/studio/catalog', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      : await fetch(`/api/studio/catalog/${(editing as CatalogItem).id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    setSaving(false)
    if (!res.ok) { const d = await res.json().catch(() => null); setError(d?.error || 'Couldn’t save. Try again.'); return }
    setEditing(null)
    load()
  }

  async function remove() {
    if (!askRemove) { setAskRemove(true); return }
    setSaving(true)
    await fetch(`/api/studio/catalog/${(editing as CatalogItem).id}`, { method: 'DELETE' })
    setSaving(false)
    setEditing(null)
    load()
  }

  const q = query.trim().toLowerCase()
  const visible = items.filter(i => !q || `${i.label} ${i.description ?? ''}`.toLowerCase().includes(q))
  const groups = ESTIMATE_SECTIONS.filter(s => filter === 'all' || s.id === filter)
    .map(s => ({ ...s, items: visible.filter(i => (i.section ?? 'decor') === s.id) }))
    .filter(g => g.items.length || filter !== 'all')

  const priceNum = form.sizes.length ? Math.min(...form.sizes.map(s => parseFloat(s.price)).filter(n => n > 0)) : parseFloat(form.price)
  const costNum = parseFloat(form.cost)
  const keep = form.section !== 'sourced' && costNum >= 0 && priceNum > 0 && Number.isFinite(priceNum) ? priceNum - costNum : null

  return (
    <div className="pl">
      <div className="pl-head">
        <Link href="/studio/estimates" className="pl-back" aria-label="Back to Estimates"><ChevronLeft size={22} /></Link>
        <h1>Price List</h1>
        <label className="pl-search">
          <Search size={16} />
          <input type="search" placeholder="Find an item" value={query} onChange={e => setQuery(e.target.value)} aria-label="Search the price list" />
        </label>
        <button type="button" className="pl-add" onClick={() => open('new')}><Plus size={17} /> Add item</button>
      </div>
      <p className="pl-lead">Your library. When you build an estimate, “Add to Your Décor” shows your Décor items here, with photos and sizes. Changing something here never changes an estimate you already sent.</p>

      <div className="pl-chips">
        <button type="button" className={filter === 'all' ? 'on' : ''} onClick={() => setFilter('all')}>All {items.length}</button>
        {ESTIMATE_SECTIONS.map(s => (
          <button key={s.id} type="button" className={filter === s.id ? 'on' : ''} onClick={() => setFilter(s.id)}>
            <em style={{ background: SEC_VAR[s.id] }} />{s.short} {items.filter(i => (i.section ?? 'decor') === s.id).length}
          </button>
        ))}
      </div>

      {loading ? <div className="pl-empty">Loading…</div>
        : items.length === 0 ? <div className="pl-empty">Nothing here yet. Tap <b>Add item</b> to start your library.</div>
        : groups.length === 0 ? <div className="pl-empty">Nothing matches.</div>
        : groups.map(g => {
          const Icon = SECTION_ICONS[g.id]
          return (
            <section key={g.id} className="pl-group">
              <div className="pl-gh"><i style={{ background: SEC_VAR[g.id] }} /><h2>{STUDIO_SECTION_NAMES[g.id]}</h2><span>{g.items.length} item{g.items.length === 1 ? '' : 's'}</span></div>
              {g.items.length === 0 ? (
                <div className="pl-empty">No {g.short} items yet. <button type="button" className="pl-link" onClick={() => open('new', g.id)}><Plus size={15} /> Add one</button></div>
              ) : (
                <div className="pl-grid">
                  {g.items.map(item => (
                    <button key={item.id} type="button" className="pl-card" onClick={() => open(item)}>
                      <div className="pl-ph" style={item.photo_url ? undefined : { background: SECTION_STYLE[g.id].soft }}>
                        {item.photo_url ? <img src={item.photo_url} alt="" loading="lazy" /> : <Icon size={26} color={SECTION_STYLE[g.id].color} />}
                      </div>
                      <div className="pl-body">
                        <div className="pl-name">{item.label}</div>
                        <div className="pl-price">{priceLine(item)}</div>
                        {(item.options?.length > 0 || item.cost != null || item.show_on_website) && (
                          <div className="pl-tags">
                            {item.options?.length > 0 && <b>{item.options.length} sizes</b>}
                            {item.cost != null && <b>Costs you {fmt(Number(item.cost))}</b>}
                            {item.show_on_website && <b className="web">Website</b>}
                          </div>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </section>
          )
        })}

      {editing && (
        <div className="pl-sheet" onClick={e => { if (e.target === e.currentTarget) setEditing(null) }}>
          <div className="in" role="dialog" aria-label={editing === 'new' ? 'New item' : 'Edit item'}>
            <h3>{editing === 'new' ? 'New item' : 'Edit item'}</h3>

            <label className="pl-lab">Photo</label>
            <div className="pl-photo">
              <div className="pl-ph" style={form.photo_url ? undefined : { background: SECTION_STYLE[form.section].soft }}>
                {form.photo_url ? <img src={form.photo_url} alt="" /> : <ImageIcon size={22} color={SECTION_STYLE[form.section].color} />}
              </div>
              <div style={{ display: 'grid', gap: 6, justifyItems: 'start' }}>
                <button type="button" className="pl-btn" onClick={openPicker}>{form.photo_url ? 'Change photo' : 'Choose from My Work'}</button>
                {form.photo_url && <button type="button" className="pl-link" onClick={() => setForm(f => ({ ...f, photo_url: null }))}>Remove photo</button>}
              </div>
            </div>

            <label className="pl-lab" htmlFor="pl-n">Name</label>
            <input id="pl-n" className="pl-in" value={form.label} placeholder="e.g. Balloon Garland" onChange={e => setForm(f => ({ ...f, label: e.target.value }))} />
            <label className="pl-lab" htmlFor="pl-d">Description (clients see this)</label>
            <textarea id="pl-d" className="pl-in" value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />

            <label className="pl-lab">Part of the estimate</label>
            <div className="pl-seg">
              {ESTIMATE_SECTIONS.map(s => (
                <button key={s.id} type="button" className={form.section === s.id ? 'on' : ''} onClick={() => setForm(f => ({ ...f, section: s.id }))}><em style={{ background: SEC_VAR[s.id] }} />{s.short}</button>
              ))}
            </div>

            <label className="pl-lab">Sizes {form.sizes.length > 0 && '(each with its own price)'}</label>
            {form.sizes.map((s, i) => (
              <div key={i} className="pl-size">
                <input className="pl-in" aria-label="Size" placeholder="e.g. 10 ft" value={s.label} onChange={e => setForm(f => ({ ...f, sizes: f.sizes.map((x, j) => j === i ? { ...x, label: e.target.value } : x) }))} />
                <input className="pl-in" aria-label="Price" type="number" inputMode="decimal" placeholder="$" value={s.price} onChange={e => setForm(f => ({ ...f, sizes: f.sizes.map((x, j) => j === i ? { ...x, price: e.target.value } : x) }))} />
                <button type="button" className="pl-x" aria-label="Remove size" onClick={() => setForm(f => ({ ...f, sizes: f.sizes.filter((_, j) => j !== i) }))}><X size={17} /></button>
              </div>
            ))}
            <div><button type="button" className="pl-link" onClick={() => setForm(f => ({ ...f, sizes: [...f.sizes, { label: '', price: '' }] }))}><Plus size={15} /> Add a size{form.sizes.length ? '' : ' (6 ft, 10 ft…)'}</button></div>

            {form.sizes.length === 0 && (
              <>
                <label className="pl-lab">{form.section === 'sourced' ? 'What it costs you' : 'Price'}</label>
                <div className="pl-row2">
                  <input className="pl-in" type="number" inputMode="decimal" placeholder="$" aria-label="Price" value={form.price} onChange={e => setForm(f => ({ ...f, price: e.target.value }))} />
                  <select className="pl-in" aria-label="Priced" value={form.pricing_type === 'per_unit' ? form.unit : 'flat'}
                    onChange={e => setForm(f => e.target.value === 'flat' ? { ...f, pricing_type: 'flat' } : { ...f, pricing_type: 'per_unit', unit: e.target.value })}>
                    <option value="flat">Flat</option>
                    {CATALOG_UNITS.map(u => <option key={u} value={u}>per {u}</option>)}
                  </select>
                </div>
                {form.section === 'sourced' && <p className="pl-note">Sourced items go on estimates at your cost; your sourcing fee is added on top.</p>}
              </>
            )}

            {form.section !== 'sourced' && (
              <div className="pl-private">
                <label className="pl-lab" htmlFor="pl-c">Only you see this · what it costs you</label>
                <div className="pl-row2">
                  <input id="pl-c" className="pl-in" type="number" inputMode="decimal" placeholder="Your cost $" value={form.cost} onChange={e => setForm(f => ({ ...f, cost: e.target.value }))} />
                  <input className="pl-in" aria-label="Where you buy it" placeholder="Where" value={form.vendor} onChange={e => setForm(f => ({ ...f, vendor: e.target.value }))} />
                </div>
                {keep != null && form.cost !== '' && <p>You keep {fmt(keep)}{priceNum > 0 ? ` (${Math.round(keep / priceNum * 100)}%)` : ''}{form.sizes.length ? ' on the smallest size' : ''}</p>}
              </div>
            )}
            {form.section === 'sourced' && (
              <>
                <label className="pl-lab" htmlFor="pl-v">Where you buy it (only you see this)</label>
                <input id="pl-v" className="pl-in" placeholder="Store or website" value={form.vendor} onChange={e => setForm(f => ({ ...f, vendor: e.target.value }))} />
              </>
            )}

            <button type="button" className={`pl-toggle${form.show_on_website ? ' on' : ''}`} onClick={() => setForm(f => ({ ...f, show_on_website: !f.show_on_website }))} aria-pressed={form.show_on_website}>
              <i />
              <span>Show on the website<small>Saved for the Grab &amp; Go shop. Nothing shows on the website yet.</small></span>
            </button>

            {error && <p className="pl-err">{error}</p>}
            <div className="pl-foot">
              {editing !== 'new' && <button type="button" className={`pl-btn danger${askRemove ? ' ask' : ''}`} onClick={remove} disabled={saving} onBlur={() => setAskRemove(false)}><Trash2 size={15} /> {askRemove ? 'Remove it' : 'Remove'}</button>}
              <span className="sp" />
              <button type="button" className="pl-btn" onClick={() => setEditing(null)}>Cancel</button>
              <button type="button" className="pl-btn pri" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
            </div>
          </div>
        </div>
      )}

      {picker && (
        <div className="pl-pick" role="dialog" aria-label="Choose a photo from My Work">
          <header><h3>Choose a photo</h3><button type="button" className="pl-btn" onClick={() => setPicker(null)}>Cancel</button></header>
          {picker.length === 0 ? <div className="pl-empty">Loading My Work…</div> : (
            <div className="grid">
              {picker.map(m => {
                const src = m.type === 'video' ? m.thumbnail_url! : m.url
                return <button key={m.id} type="button" onClick={() => { setForm(f => ({ ...f, photo_url: src })); setPicker(null) }}><img src={m.thumbnail_url || src} alt="" loading="lazy" /></button>
              })}
            </div>
          )}
        </div>
      )}

      <StudioNav />
    </div>
  )
}
