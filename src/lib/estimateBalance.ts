import { normalizeLink, linkShowOf, type LinkShow } from './itemLinks'

export type EstimatePayment = {
  id: string
  amount: number | string
  method: string
  note?: string | null
  created_at: string
}

// One line on an estimate. `price` is always the FINAL per-line amount the
// client pays (list price minus any per-line discount) — it's what sums into
// `quoted_total`, so every downstream reader (Stripe, balance math, PDF,
// receipts) keeps working without knowing line discounts exist.
//
// The extra fields are only present when Monica gave that line its own
// discount. An item with just {label, description, price} is a plain,
// undiscounted line — the shape every estimate used before line discounts.
export type CustomItem = {
  label: string
  description?: string
  price: number
  listPrice?: number | null            // full value before the per-line discount
  discountType?: 'percent' | 'flat' | null
  discountValue?: number | null
  discountNote?: string | null         // per-line reason, shown to the client
  // ── Sections (2026-12-12, Estimate Editor 2.0) ──
  // Which part of the estimate this line belongs to. Missing = 'decor', so
  // every estimate made before sections reads exactly as it always did.
  section?: EstimateSection
  // Lines Studio prices for Monica:
  //  'sourcing_fee' = a % (or flat $) of the "Sourced for you" lines
  //  'hourly'       = hours × rate (planning & coordination)
  kind?: 'sourcing_fee' | 'hourly' | null
  feeType?: 'percent' | 'flat' | null
  feeValue?: number | null
  hours?: number | null
  rate?: number | null
  // ── Link (2026-12-20) ── one web address on the line and how the client
  // sees it. Missing linkShow = 'private' (only Monica). See lib/itemLinks.ts.
  link?: string | null
  linkShow?: LinkShow | null
}

export type EstimateSection = 'decor' | 'sourced' | 'planning' | 'delivery'

// Order + client-facing names. One place, used by Studio, the client page and the PDF.
export const ESTIMATE_SECTIONS: { id: EstimateSection; label: string; short: string }[] = [
  { id: 'decor', label: 'Your Décor by Blue Luna', short: 'Décor' },
  { id: 'sourced', label: 'Sourced for You', short: 'Sourced' },
  { id: 'planning', label: 'Planning & Coordination', short: 'Planning' },
  { id: 'delivery', label: 'Delivery, Setup & Cleanup', short: 'Delivery' },
]

// Defaults Monica can change on every estimate (Shawn, 2026-12-12).
export const DEFAULT_SOURCING_FEE_PERCENT = 15
export const DEFAULT_COORDINATION_RATE = 65
export const DEFAULT_COORDINATION_HOURS = 3
export const FREE_CHANGE_ROUNDS = 2

export function sectionOf(item: Pick<CustomItem, 'section'>): EstimateSection {
  return item.section && ESTIMATE_SECTIONS.some(s => s.id === item.section) ? item.section : 'decor'
}

// Re-prices the lines Studio calculates (sourcing fee, hourly) from the rest
// of the estimate. Run on every save, server-side too, so the stored price
// can never drift from the items it's based on.
export function recalcItems(items: CustomItem[] | null | undefined): CustomItem[] {
  const list = (items ?? []).map(it => {
    const copy = { ...it }
    // Links: only real web addresses are kept, and the client sees one only
    // when Monica chose Button or Text link.
    if ('link' in copy || 'linkShow' in copy) {
      const link = normalizeLink(copy.link)
      if (link) { copy.link = link; copy.linkShow = linkShowOf(copy) }
      else { delete copy.link; delete copy.linkShow }
    }
    return copy
  })
  const sourcedBase = round2(list
    .filter(it => sectionOf(it) === 'sourced' && it.kind !== 'sourcing_fee')
    .reduce((sum, it) => sum + computeLinePrice(it), 0))
  return list.map(it => {
    if (it.kind === 'hourly') {
      const hours = Math.max(0, Number(it.hours) || 0)
      const rate = Math.max(0, Number(it.rate) || 0)
      return { ...it, hours, rate, ...withLineDiscount(it, round2(hours * rate)) }
    }
    if (it.kind === 'sourcing_fee') {
      const value = Math.max(0, Number(it.feeValue) || 0)
      const feeType = it.feeType === 'flat' ? 'flat' : 'percent'
      const price = feeType === 'flat' ? round2(value) : round2(sourcedBase * (value / 100))
      return { ...it, section: 'sourced' as const, feeType, feeValue: value, ...withLineDiscount(it, price) }
    }
    return it
  })
}

// Planning and the sourcing fee are re-priced on every save. A "% off" on
// them (e.g. 100% off, "Pro bono research") applies to the new full value,
// so the client sees what it would have cost and what they save.
function withLineDiscount(it: CustomItem, full: number) {
  const pct = Math.min(100, Math.max(0, Number(it.discountValue) || 0))
  if (it.discountType !== 'percent' || pct <= 0) {
    return { price: full, listPrice: null, discountType: null, discountValue: null, discountNote: null }
  }
  return {
    price: computeLinePrice({ price: full, listPrice: full, discountType: 'percent', discountValue: pct }),
    listPrice: full, discountType: 'percent' as const, discountValue: pct,
    discountNote: (it.discountNote ?? '').trim() || null,
  }
}

// Lines grouped by section, in section order, skipping empty sections.
export function groupBySection(items: CustomItem[] | null | undefined) {
  const list = items ?? []
  return ESTIMATE_SECTIONS
    .map(s => {
      const lines = list.filter(it => sectionOf(it) === s.id)
      return { ...s, lines, subtotal: round2(lines.reduce((sum, it) => sum + computeLinePrice(it), 0)) }
    })
    .filter(g => g.lines.length > 0)
}

// Section look, shared by the client page and the PDF (light backgrounds).
// Studio uses the same hues through its theme tokens.
export const SECTION_STYLE: Record<EstimateSection, { color: string; soft: string }> = {
  decor: { color: '#3A8F8F', soft: '#E3F3F3' },
  sourced: { color: '#9A7433', soft: '#F7EFE0' },
  planning: { color: '#B04F6D', soft: '#F9E8EE' },
  delivery: { color: '#4D7D5C', soft: '#E6F1E9' },
}

// What Monica calls each section inside Studio.
export const STUDIO_SECTION_NAMES: Record<EstimateSection, string> = {
  decor: 'Your Décor',
  sourced: 'Sourced for You',
  planning: 'Planning & Coordination',
  delivery: 'Delivery, Setup & Cleanup',
}

const nameKey = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')

// A section holding one line named like the section ("Planning & Coordination"
// under Planning & Coordination) shows once: the section header carries the
// price and the line's details sit under it. No repeated title or price.
export function isSingleLineSection(group: { id: EstimateSection; label: string; lines: CustomItem[] }): boolean {
  if (group.lines.length !== 1 || group.id === 'sourced') return false
  const n = nameKey(group.lines[0].label)
  return [group.label, STUDIO_SECTION_NAMES[group.id]].some(name => nameKey(name) === n)
}

export function hasSourcedItems(items: CustomItem[] | null | undefined): boolean {
  return (items ?? []).some(it => sectionOf(it) === 'sourced' && it.kind !== 'sourcing_fee')
}

export type EstimateForBalance = {
  quoted_total: number | string
  discount_type?: string | null
  discount_value?: number | string | null
  deposit_type?: string | null
  deposit_value?: number | string | null
  custom_items?: CustomItem[] | null
}

// The net price of a single line = its list price minus its own discount.
export function computeLinePrice(item: {
  price: number | string
  listPrice?: number | null
  discountType?: string | null
  discountValue?: number | null
}): number {
  const list = Number(item.listPrice ?? item.price) || 0
  const value = Number(item.discountValue) || 0
  if (!item.discountType || value <= 0) return round2(list)
  if (item.discountType === 'percent') return round2(Math.max(0, list - list * (value / 100)))
  if (item.discountType === 'flat') return round2(Math.max(0, list - Math.min(value, list)))
  return round2(list)
}

// How much this one line saves the client.
export function lineItemSavings(item: {
  price: number | string
  listPrice?: number | null
  discountType?: string | null
  discountValue?: number | null
}): number {
  const list = Number(item.listPrice ?? item.price) || 0
  return round2(Math.max(0, list - computeLinePrice(item)))
}

// Net total across every line — the number that should be written to
// `quoted_total` whenever items change.
export function customItemsNetTotal(items: CustomItem[] | null | undefined): number {
  return round2((items ?? []).reduce((sum, it) => sum + computeLinePrice(it), 0))
}

// The estimate-level discount never comes off "Sourced for you" lines: those
// are at Monica's cost, so discounting them would lose her money. On every
// estimate without sections this is the full total, same as before.
export function discountBase(est: EstimateForBalance): number {
  const total = Number(est.quoted_total) || 0
  const sourced = (est.custom_items ?? [])
    .filter(it => sectionOf(it) === 'sourced')
    .reduce((sum, it) => sum + computeLinePrice(it), 0)
  return round2(Math.max(0, total - sourced))
}

export function computeDiscountAmount(est: EstimateForBalance): number {
  const total = discountBase(est)
  const value = Number(est.discount_value) || 0
  if (!est.discount_type || !value) return 0
  if (est.discount_type === 'percent') return round2(total * (value / 100))
  if (est.discount_type === 'flat') return round2(Math.min(value, total))
  return 0
}

export type EstimateBalance = {
  grossSubtotal: number      // full value of every line, before any discount
  lineDiscountAmount: number // total taken off via per-line discounts
  subtotal: number           // net of line discounts (== quoted_total)
  discountAmount: number      // the one estimate-level discount, applied to subtotal
  totalSavings: number        // lineDiscountAmount + discountAmount
  finalTotal: number
  totalPaid: number
  amountOwed: number
  suggestedDeposit: number
  isPaidInFull: boolean
}

// Defaults to 50% of the final total unless Monica has set a different
// deposit on this specific estimate (percent or flat dollar amount).
export function computeSuggestedDeposit(est: EstimateForBalance, finalTotal: number): number {
  const type = est.deposit_type === 'flat' ? 'flat' : 'percent'
  const value = est.deposit_value != null && est.deposit_value !== '' ? Number(est.deposit_value) : 50
  if (type === 'flat') return round2(Math.min(value, finalTotal))
  return round2(finalTotal * (value / 100))
}

export function computeBalance(est: EstimateForBalance, payments: EstimatePayment[]): EstimateBalance {
  const subtotal = Number(est.quoted_total) || 0
  const lineDiscountAmount = round2(
    (est.custom_items ?? []).reduce((sum, it) => sum + lineItemSavings(it), 0)
  )
  const grossSubtotal = round2(subtotal + lineDiscountAmount)
  const discountAmount = computeDiscountAmount(est)
  const finalTotal = round2(Math.max(0, subtotal - discountAmount))
  const totalPaid = round2(payments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0))
  const amountOwed = round2(Math.max(0, finalTotal - totalPaid))
  const suggestedDeposit = computeSuggestedDeposit(est, finalTotal)
  return {
    grossSubtotal,
    lineDiscountAmount,
    subtotal,
    discountAmount,
    totalSavings: round2(lineDiscountAmount + discountAmount),
    finalTotal,
    totalPaid,
    amountOwed,
    suggestedDeposit,
    isPaidInFull: finalTotal > 0 && amountOwed <= 0,
  }
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}
