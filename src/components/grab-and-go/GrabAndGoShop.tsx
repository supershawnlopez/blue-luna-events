'use client'

import { useMemo, useState } from 'react'
import s from './shop.module.css'
import { scene, thumb, lineArt } from './art'
import {
  BUILDS, FIXED, COLORS, MAX_COLORS, MIN_DAYS_AHEAD, RENTAL_DEPOSIT, RENTAL_TERMS, STYLE_RATE, TIME_WINDOWS,
  archTall, deliveryFor, priceLine, type BuildId, type CartLine, type Style,
} from '@/lib/grabAndGo'

type Step = 'shop' | 'item' | 'review' | 'when' | 'sum' | 'done'
const money = (n: number) => '$' + n.toLocaleString('en-US')
const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ')
const isBuild = (id: string): id is BuildId => id in BUILDS
const localIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const fromIso = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d, 12) }
const longDate = (iso: string) => fromIso(iso).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })

const prettyPhone = (p: string) => { const d = p.replace(/\D/g, '').slice(-10); return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : p }

export default function GrabAndGoShop() {
  const [step, setStep] = useState<Step>('shop')
  const [cur, setCur] = useState<string>('garland')
  const [size, setSize] = useState(0)
  const [style, setStyle] = useState<Style>('organic')
  const [pair, setPair] = useState(true)
  const [colors, setColors] = useState<string[]>([])
  const [qty, setQty] = useState(1)
  const [cart, setCart] = useState<CartLine[]>([])
  const [how, setHow] = useState<'pickup' | 'delivery' | null>(null)
  const [zip, setZip] = useState('')
  const [address, setAddress] = useState('')
  const [date, setDate] = useState<string | null>(null)
  const [win, setWin] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [pref, setPref] = useState<'text' | 'call'>('text')
  const [note, setNote] = useState('')
  const [termsOk, setTermsOk] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const go = (to: Step) => { setStep(to); setErr(''); window.scrollTo({ top: 0 }) }

  const priced = useMemo(() => cart.map(l => priceLine(l)!), [cart])
  const subtotal = priced.reduce((a, l) => a + l.price, 0)
  const hasRental = priced.some(l => l.rental)
  const mustDeliver = priced.some(l => l.mustDeliver)
  const zipInfo = zip.length === 5 ? deliveryFor(zip) : null
  const deliveryFee = how === 'delivery' ? (zipInfo?.fee ?? 0) : 0
  const deposit = hasRental ? RENTAL_DEPOSIT : 0
  const total = subtotal + deliveryFee + deposit

  const draft: CartLine = isBuild(cur)
    ? { kind: 'build', id: cur, size, style, colors, pair }
    : { kind: 'fixed', id: cur, size, colors, qty }
  const draftPrice = priceLine(draft)?.price ?? null

  const days = useMemo(() => Array.from({ length: 28 }, (_, i) => {
    const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + MIN_DAYS_AHEAD + i); return d
  }), [])

  function pick(id: string) {
    setCur(id); setColors([]); setQty(1); setPair(true); setStyle('organic')
    setSize(id === 'garland' ? 3 : id === 'arch' ? 1 : id === 'column' ? 2 : 0)
    go('item')
  }
  function toggleColor(n: string) {
    setColors(c => c.includes(n) ? c.filter(x => x !== n) : c.length < MAX_COLORS ? [...c, n] : c)
  }
  function add() {
    if (draftPrice == null) return
    setCart(c => [...c, draft])
    if (priceLine(draft)?.mustDeliver && how === 'pickup') setHow('delivery')
    go('review')
  }

  async function send() {
    setBusy(true); setErr('')
    try {
      const res = await fetch('/api/grab-and-go/request', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: cart, how, zip, address, date, timeWindow: win, name, phone, email, contactPref: pref, note, rentalTermsAgreed: hasRental && termsOk }),
      })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) { setErr(j.error || 'Something went wrong. Please try again.'); return }
      go('done')
    } catch {
      setErr('No connection. Please try again.')
    } finally { setBusy(false) }
  }

  const colorPicker = (extraNote: string) => (
    <>
      <div className={s.lab}>Colors · up to {MAX_COLORS}{extraNote}{colors.length ? ` · ${colors.join(', ')}` : ''}</div>
      <div className={s.chips}>
        {COLORS.map(c => (
          <button key={c.name} type="button" aria-label={c.name} aria-pressed={colors.includes(c.name)}
            className={cx(s.sw, colors.includes(c.name) && s.on)} style={{ background: c.hex }} onClick={() => toggleColor(c.name)} />
        ))}
      </div>
    </>
  )

  // Price strip above the Add button: this item's price, plus the request so far.
  function draftSummary() {
    if (isBuild(cur)) {
      const b = BUILDS[cur], ft = b.sizes[size]
      const sizeText = cur === 'arch' ? `${b.sizeNames![size]} · ${ft} ft` : `${ft} ft`
      const n = colors.length
      return [cur === 'column' ? (pair ? 'Pair' : 'One') : '', sizeText, style === 'organic' ? 'Organic' : 'Classic', n ? `${n} color${n > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ')
    }
    const f = FIXED.find(x => x.id === cur)!
    const n = colors.length
    return [f.sizes[size]?.[0], qty > 1 ? `×${qty}` : '', f.colors && n ? `${n} color${n > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ')
  }
  const priceStrip = (
    <div className={s.strip}>
      <div className={s.stripMain}>
        <span>{draftSummary()}</span>
        <b>{draftPrice == null ? '—' : money(draftPrice)}</b>
      </div>
      {cart.length > 0 && <div className={s.stripSub}>Your request so far: {cart.length} item{cart.length > 1 ? 's' : ''} · {money(subtotal)}</div>}
    </div>
  )

  let body: React.ReactNode = null
  let bar: React.ReactNode = null

  if (step === 'shop') {
    body = (
      <div className={s.wrap}>
        <div className={s.head}>
          <div className="eyebrow" style={{ justifyContent: 'center' }}><div className="eyebrow-line" /><span className="eyebrow-text">Tucson, AZ</span><div className="eyebrow-line" /></div>
          <h1 className={s.h1}>Grab &amp; Go <em>Balloon Décor</em></h1>
          <p className={s.lede}>Ready-made garlands, arches and columns in your colors. Pick it up or we deliver, by appointment. Order at least {MIN_DAYS_AHEAD} days ahead.</p>
        </div>
        <div className={s.cats}>
          {[['build', 'Garlands, arches & columns'], ['extras', 'Extras'], ['rent', 'Rentals']].map(([k, l]) => (
            <button key={k} type="button" className={s.chip} onClick={() => document.getElementById('gg-' + k)?.scrollIntoView({ behavior: 'smooth' })}>{l}</button>
          ))}
        </div>
        <h2 className={s.sec} id="gg-build">Garlands, arches &amp; columns</h2>
        <p className={s.secsub}>Pick the size, the style and up to {MAX_COLORS} colors. Yours to keep, nothing to return.</p>
        <div className={s.grid}>
          {(Object.keys(BUILDS) as BuildId[]).map(id => (
            <button key={id} type="button" className={s.card} onClick={() => pick(id)}>
              <div dangerouslySetInnerHTML={{ __html: thumb(id) }} />
              <b>{BUILDS[id].name}</b>
              <span>From {money(priceLine({ kind: 'build', id, size: 0, style: 'classic', colors: ['White'], pair: id === 'column' })!.price)}</span>
            </button>
          ))}
        </div>
        {(['extras', 'rent'] as const).map(cat => (
          <div key={cat}>
            <h2 className={s.sec} id={'gg-' + cat}>{cat === 'extras' ? 'Extras' : 'Rentals'}</h2>
            <p className={s.secsub}>{cat === 'extras' ? 'Small pieces to finish the look.' : `Pickup only. Pick up the day before, bring it back the day after. ${money(RENTAL_DEPOSIT)} refundable damage deposit.`}</p>
            <div className={s.grid}>
              {FIXED.filter(f => f.cat === cat).map(f => (
                <button key={f.id} type="button" className={cx(s.card, s.icon)} onClick={() => pick(f.id)}>
                  <div dangerouslySetInnerHTML={{ __html: lineArt(f.id) }} />
                  <b>{f.name}</b>
                  <span>{f.sizes.length > 1 ? 'From ' : ''}{money(f.sizes[0][1])}</span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    )
    if (cart.length) bar = <button type="button" className={cx(s.btn, s.teal)} onClick={() => go('review')}>Your request · {cart.length} item{cart.length > 1 ? 's' : ''} · {money(subtotal)}</button>
  }

  if (step === 'item' && isBuild(cur)) {
    const b = BUILDS[cur], ft = b.sizes[size], tall = archTall(ft)
    body = (
      <div className={s.wrap}>
        <button type="button" className={s.back} onClick={() => go('shop')}>‹ All items</button>
        <div className={s.item}>
          <div className={s.stage}>
            <div className={s.art} dangerouslySetInnerHTML={{ __html: scene(cur, cur === 'arch' ? tall : ft, style, colors, pair) }} />
            <p className={s.cap}>Drawn to size next to a 5½ ft person.{cur === 'arch' ? ` About ${tall} ft tall.` : ''}</p>
          </div>
          <div>
            <h1 className={s.h2}>{b.name}</h1>
            <p className={s.sub}>{b.blurb}</p>
            <div className={s.lab}>{cur === 'garland' ? 'Length' : cur === 'arch' ? 'Size' : 'Height'}</div>
            <div className={s.chips}>
              {b.sizes.map((o, i) => (
                <button key={o} type="button" className={cx(s.chip, size === i && s.on)} onClick={() => setSize(i)}>{b.sizeNames ? `${b.sizeNames[i]} · ` : ''}{o} ft</button>
              ))}
            </div>
            {cur === 'arch' && tall > 8 && <div className={s.warn}>Arches this big are delivery only. They don&apos;t fit in most cars.</div>}
            {cur === 'column' && (
              <>
                <div className={s.lab}>How many</div>
                <div className={s.seg}>
                  <button type="button" className={cx(s.opt, pair && s.on)} onClick={() => setPair(true)}><b>A pair</b><span>One on each side</span></button>
                  <button type="button" className={cx(s.opt, !pair && s.on)} onClick={() => setPair(false)}><b>Just one</b><span>A single column</span></button>
                </div>
              </>
            )}
            <div className={s.lab}>Style</div>
            <div className={s.seg}>
              {(['organic', 'classic'] as Style[]).map(st => (
                <button key={st} type="button" className={cx(s.opt, style === st && s.on)} onClick={() => setStyle(st)}>
                  <b>{st === 'organic' ? 'Organic' : 'Classic'} · ${STYLE_RATE[st]}/ft</b>
                  <span>{st === 'organic' ? 'Mixed sizes, full and natural' : 'Same size, neat spiral pattern'}</span>
                </button>
              ))}
            </div>
            {colorPicker(` · 1 included, +$2/ft each extra (at least $20)${cur === 'column' ? ' per column' : ''}`)}
          </div>
        </div>
      </div>
    )
    bar = <>{priceStrip}<button type="button" className={s.btn} disabled={draftPrice == null} onClick={add}>{draftPrice == null ? 'Pick your colors' : 'Add to my request'}</button></>
  }

  if (step === 'item' && !isBuild(cur)) {
    const f = FIXED.find(x => x.id === cur)!
    body = (
      <div className={s.wrap}>
        <button type="button" className={s.back} onClick={() => go('shop')}>‹ All items</button>
        <div className={s.item}>
          <div className={cx(s.stage, s.flat)}>
            <div className={cx(s.art, s.icon)} dangerouslySetInnerHTML={{ __html: lineArt(f.id) }} />
          </div>
          <div>
            <h1 className={s.h2}>{f.name}</h1>
            <p className={s.sub}>{f.blurb}</p>
            {f.cat === 'rent' && <div className={s.note} style={{ marginTop: 0 }}>Rental · pickup only, at the studio. Plus a {money(RENTAL_DEPOSIT)} refundable damage deposit (once per order).</div>}
            {f.sizes.length > 1 && (
              <>
                <div className={s.lab}>Size</div>
                <div className={s.chips}>
                  {f.sizes.map(([l, p], i) => <button key={l} type="button" className={cx(s.chip, size === i && s.on)} onClick={() => setSize(i)}>{l} · {money(p)}</button>)}
                </div>
              </>
            )}
            {f.colors && colorPicker('')}
            <div className={s.lab}>How many</div>
            <div className={s.qty}>
              <button type="button" aria-label="Fewer" onClick={() => setQty(q => Math.max(1, q - 1))}>−</button>
              <b>{qty}</b>
              <button type="button" aria-label="More" onClick={() => setQty(q => Math.min(10, q + 1))}>+</button>
            </div>
            {f.cat === 'rent' && (
              <div className={s.terms}>
                <b>Rental terms</b>
                <ul>{RENTAL_TERMS.map(x => <li key={x}>{x}</li>)}</ul>
                <label className={s.agree}>
                  <input type="checkbox" checked={termsOk} onChange={e => setTermsOk(e.target.checked)} />
                  <span>I agree to the rental terms</span>
                </label>
              </div>
            )}
          </div>
        </div>
      </div>
    )
    const needTerms = f.cat === 'rent' && !termsOk
    bar = <>{priceStrip}<button type="button" className={s.btn} disabled={draftPrice == null || needTerms} onClick={add}>{draftPrice == null ? 'Pick your colors' : needTerms ? 'Agree to the rental terms' : 'Add to my request'}</button></>
  }

  if (step === 'review') {
    const blockPickup = how === 'pickup' && mustDeliver
    body = (
      <div className={s.narrow}>
        <button type="button" className={s.back} onClick={() => go('shop')}>‹ Keep shopping</button>
        <h1 className={s.h2}>Your request</h1>
        {priced.map((l, i) => (
          <div key={i} className={s.row}>
            <span><b>{l.label}</b><small>{l.detail}</small></span>
            <span>{money(l.price)}<br /><button type="button" className={s.link} onClick={() => { const next = cart.filter((_, k) => k !== i); setCart(next); if (!next.length) go('shop') }}>Remove</button></span>
          </div>
        ))}
        <div className={s.lab}>How do you want it?</div>
        <button type="button" className={cx(s.opt, how === 'pickup' && s.on)} onClick={() => setHow('pickup')}>
          <b>I&apos;ll pick it up · Free</b><span>At our studio near downtown Tucson. Monica sends you the address when she confirms.</span>
        </button>
        <button type="button" className={cx(s.opt, how === 'delivery' && s.on)} onClick={() => setHow('delivery')}>
          <b>Deliver it to me</b><span>$40 up to 10 miles, $60 up to 20 miles. Farther, Monica quotes it.</span>
        </button>
        {blockPickup && <div className={s.warn}>Your arch is too big for most cars. Please choose delivery.</div>}
        {how === 'delivery' && hasRental && <div className={s.note}>Rentals are still picked up and returned at the studio.</div>}
        {how === 'delivery' && (
          <>
            <div className={s.lab}>Delivery address</div>
            <input className={s.input} id="gg-address" autoComplete="street-address" placeholder="Street address" value={address} onChange={e => setAddress(e.target.value)} />
            <input className={s.input} id="gg-zip" style={{ marginTop: 10 }} inputMode="numeric" autoComplete="postal-code" maxLength={5} placeholder="ZIP code" value={zip} onChange={e => setZip(e.target.value.replace(/\D/g, '').slice(0, 5))} />
            {zip.length === 5 && (
              zipInfo?.fee != null
                ? <div className={s.fee}>{zipInfo.area}, about {zipInfo.miles} miles from the studio. Delivery <b>{money(zipInfo.fee)}</b></div>
                : <div className={s.warn}>{zipInfo ? `${zipInfo.area} is about ${zipInfo.miles} miles away. ` : ''}Monica will tell you the delivery fee when she confirms.</div>
            )}
          </>
        )}
      </div>
    )
    const ready = cart.length > 0 && how && !blockPickup && (how === 'pickup' || (zip.length === 5 && address.trim()))
    bar = <button type="button" className={s.btn} disabled={!ready} onClick={() => go('when')}>Pick a day</button>
  }

  if (step === 'when') {
    body = (
      <div className={s.narrow}>
        <button type="button" className={s.back} onClick={() => go('review')}>‹ Back</button>
        <h1 className={s.h2}>When is your event?</h1>
        <p className={s.sub}>By appointment, at least {MIN_DAYS_AHEAD} days ahead. Pick a day and a time of day; Monica confirms the exact time.</p>
        <div className={s.days}>
          {days.map(d => {
            const iso = localIso(d)
            return (
              <button key={iso} type="button" className={cx(s.day, date === iso && s.on)} onClick={() => setDate(iso)}>
                {d.toLocaleDateString('en-US', { weekday: 'short' })}<b>{d.getDate()}</b>{d.toLocaleDateString('en-US', { month: 'short' })}
              </button>
            )
          })}
        </div>
        <div className={s.lab}>Time of day</div>
        <div className={s.chips}>
          {TIME_WINDOWS.map(w => <button key={w} type="button" className={cx(s.chip, win === w && s.on)} onClick={() => setWin(w)}>{w}</button>)}
        </div>
        <div className={s.lab}>Your name</div>
        <input className={s.input} id="gg-name" autoComplete="name" placeholder="First and last name" value={name} onChange={e => setName(e.target.value)} />
        <div className={s.lab}>Mobile number</div>
        <input className={s.input} id="gg-phone" type="tel" autoComplete="tel" placeholder="(520) 555-0100" value={phone} onChange={e => setPhone(e.target.value)} />
        <div className={s.lab}>Email</div>
        <input className={s.input} id="gg-email" type="email" autoComplete="email" placeholder="For your confirmation" value={email} onChange={e => setEmail(e.target.value)} />
        <div className={s.lab}>Best way to reach you</div>
        <div className={s.chips}>
          <button type="button" className={cx(s.chip, pref === 'text' && s.on)} onClick={() => setPref('text')}>Text me</button>
          <button type="button" className={cx(s.chip, pref === 'call' && s.on)} onClick={() => setPref('call')}>Call me</button>
        </div>
        <div className={s.lab}>Anything else? (optional)</div>
        <textarea className={s.input} id="gg-note" rows={3} placeholder="It's for my daughter's 16th…" value={note} onChange={e => setNote(e.target.value)} />
      </div>
    )
    const ok = date && win && name.trim() && phone.replace(/\D/g, '').length >= 10 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
    bar = <button type="button" className={s.btn} disabled={!ok} onClick={() => go('sum')}>Review</button>
  }

  if (step === 'sum' && date && win) {
    const quote = how === 'delivery' && zipInfo?.fee == null
    body = (
      <div className={s.narrow}>
        <button type="button" className={s.back} onClick={() => go('when')}>‹ Back</button>
        <h1 className={s.h2}>Look it over</h1>
        {priced.map((l, i) => <div key={i} className={s.row}><span>{l.label}<small>{l.detail}</small></span><span>{money(l.price)}</span></div>)}
        <div className={s.row}>
          <span>{how === 'pickup' ? 'Pickup at the studio' : `Delivery${zipInfo ? ' · ' + zipInfo.area : ''}`}</span>
          <span>{how === 'pickup' ? 'Free' : quote ? 'Monica quotes' : money(deliveryFee)}</span>
        </div>
        {hasRental && <div className={s.row}><span>Rental damage deposit (refundable)</span><span>{money(deposit)}</span></div>}
        <div className={cx(s.row, s.tot)}><span>Estimated total</span><span>{money(total)}</span></div>
        <div className={s.row}><span>When</span><span>{longDate(date)}, {win.toLowerCase()}</span></div>
        <div className={s.note}>Nothing is charged now. Monica will {pref === 'call' ? 'call' : 'text'} you to confirm the time, then send a link for the deposit. You&apos;ll also get a copy of this request by email.</div>
        {err && <p className={s.err} role="alert">{err}</p>}
      </div>
    )
    bar = <button type="button" className={cx(s.btn, s.teal)} disabled={busy} onClick={send}>{busy ? 'Sending…' : 'Send my request'}</button>
  }

  if (step === 'done') {
    body = (
      <div className={cx(s.narrow, s.done)}>
        <div dangerouslySetInnerHTML={{ __html: lineArt('done') }} />
        <h1 className={s.h2}>Request sent</h1>
        <p className={s.sub}>Thank you, {name.trim().split(/\s+/)[0]}! Monica will {pref === 'call' ? 'call' : 'text'} you at {prettyPhone(phone)} to confirm the time, usually within a day. A copy is on its way to {email}.</p>
      </div>
    )
    bar = <button type="button" className={s.btn} onClick={() => { setCart([]); setHow(null); setDate(null); setWin(null); setNote(''); go('shop') }}>Back to Grab &amp; Go</button>
  }

  return (
    <div className={s.page}>
      {body}
      {bar && <div className={s.bar}>{bar}</div>}
    </div>
  )
}
