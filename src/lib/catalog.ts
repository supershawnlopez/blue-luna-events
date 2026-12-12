// Price List library (step 5, 2026-12-12). One shape for the Price List
// screen, the estimate workspace and the API. cost / vendor are private to
// Monica: they never get copied onto an estimate.
import type { EstimateSection } from './estimateBalance'

export type CatalogOption = { label: string; price: number }
export type CatalogItem = {
  id: string
  label: string
  description: string | null
  pricing_type: 'flat' | 'per_unit'
  price: number
  unit: string | null
  active: boolean
  section: EstimateSection
  photo_url: string | null
  options: CatalogOption[]
  cost: number | null
  vendor: string | null
  show_on_website: boolean
}

const SECTIONS = ['decor', 'sourced', 'planning', 'delivery']

function money(v: unknown): number | null {
  const n = Number(v)
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null
}

// Cleans the library fields from a request body. Returns only keys present.
export function cleanCatalogFields(body: Record<string, unknown>): { fields: Record<string, unknown>; error?: string } {
  const f: Record<string, unknown> = {}
  if ('section' in body) {
    if (!SECTIONS.includes(String(body.section))) return { fields: f, error: 'Unknown section' }
    f.section = body.section
  }
  if ('photo_url' in body) {
    const u = body.photo_url ? String(body.photo_url) : null
    if (u && !/^https:\/\//.test(u)) return { fields: f, error: 'Photo must be a web link' }
    f.photo_url = u
  }
  if ('options' in body) {
    if (!Array.isArray(body.options)) return { fields: f, error: 'Sizes must be a list' }
    const opts: CatalogOption[] = []
    for (const o of body.options as Record<string, unknown>[]) {
      const label = String(o?.label ?? '').trim()
      const price = money(o?.price)
      if (!label && price == null) continue
      if (!label || price == null || price <= 0) return { fields: f, error: 'Each size needs a name and a price' }
      opts.push({ label: label.slice(0, 60), price })
    }
    f.options = opts.slice(0, 12)
  }
  if ('cost' in body) f.cost = body.cost === null || body.cost === '' ? null : money(body.cost)
  if ('vendor' in body) f.vendor = body.vendor ? String(body.vendor).trim().slice(0, 120) || null : null
  if ('show_on_website' in body) f.show_on_website = !!body.show_on_website
  return { fields: f }
}

// "From $300" when sizes exist (lowest size price), else the item price.
export function catalogFromPrice(item: Pick<CatalogItem, 'price' | 'options'>): number {
  const opts = item.options ?? []
  return opts.length ? Math.min(...opts.map(o => Number(o.price))) : Number(item.price)
}

function fmtMoney(n: number) {
  const whole = Number.isInteger(Math.round(n * 100) / 100)
  return `$${n.toLocaleString('en-US', whole ? { maximumFractionDigits: 0 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

// "$450", "$25 / ft" or "From $300" (sizes).
export function priceLine(item: Pick<CatalogItem, 'price' | 'options' | 'pricing_type' | 'unit'>): string {
  if (item.options?.length) return `From ${fmtMoney(catalogFromPrice(item))}`
  return item.pricing_type === 'per_unit' ? `${fmtMoney(Number(item.price))} / ${item.unit}` : fmtMoney(Number(item.price))
}
