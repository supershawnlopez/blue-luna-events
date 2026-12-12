// Grab & Go shop (approved by Shawn 2026-12-12, prices from the team's
// Tucson/Phoenix research, waiting on Monica's final OK).
// ONE source of truth: the public page shows these prices and the server
// re-figures every request from them, so a browser can never set its own price.

export type Style = 'organic' | 'classic'
export type BuildId = 'garland' | 'arch' | 'column'

export const STYLE_RATE: Record<Style, number> = { organic: 25, classic: 20 } // $ per foot
export const ARCH_FRAME = 35        // simple frame the client keeps
export const RENTAL_DEPOSIT = 100   // refundable damage deposit, once per order with rentals

// Rental terms the client agrees to before a rental goes in the cart.
// The server refuses an order with rentals unless rentalTermsAgreed is true.
export const RENTAL_TERMS = [
  'Pick it up the day before your event and bring it back the day after.',
  `The $${RENTAL_DEPOSIT} deposit comes back when everything returns clean and undamaged. Damage, missing pieces or a late return can keep part or all of it.`,
  'No tape, glue, pins or staples on the frame or the shimmer panels.',
  'Indoors, or outdoors only when there is no wind. Wind can tip a frame over.',
  'You set it up and take it down, and it is in your care until it comes back.',
]
export const MIN_DAYS_AHEAD = 5
export const MAX_COLORS = 4

export const COLORS: { name: string; hex: string }[] = [
  { name: 'White', hex: '#FFFFFF' }, { name: 'Ivory', hex: '#F3E9D2' }, { name: 'Gold', hex: '#D9B76A' },
  { name: 'Blush', hex: '#F2C9C4' }, { name: 'Teal', hex: '#5BBFBF' }, { name: 'Lavender', hex: '#CDB8E2' },
  { name: 'Sage', hex: '#A9BFA3' }, { name: 'Silver', hex: '#C9CDD1' }, { name: 'Red', hex: '#C8463E' },
  { name: 'Black', hex: '#2A2A2A' },
]

export const BUILDS: Record<BuildId, { name: string; blurb: string; unit: string; sizes: number[]; sizeNames?: string[] }> = {
  garland: { name: 'Balloon Garland', blurb: 'Sold by the foot. Ready to hang on a wall, table or doorway. Nothing to return.', unit: 'ft', sizes: [4, 6, 8, 10, 12, 14, 16, 18, 20] },
  arch: { name: 'Balloon Arch', blurb: 'Sized by feet of balloons. Comes on a simple frame that is yours to keep ($35, included). Nothing to bring back.', unit: 'ft of balloons', sizes: [8, 12, 16, 20], sizeNames: ['Small', 'Medium', 'Large', 'Extra large'] },
  column: { name: 'Balloon Columns', blurb: 'Straight pillars on a base that is yours to keep. Great at an entrance or by the cake.', unit: 'ft tall', sizes: [4, 5, 6, 7, 8] },
}

export type Fixed = { id: string; cat: 'extras' | 'rent'; name: string; blurb: string; sizes: [string, number][]; colors?: boolean }
export const FIXED: Fixed[] = [
  { id: 'kit', cat: 'extras', name: 'DIY Garland Kit', blurb: 'All the balloons, strip and glue dots for a garland you blow up yourself. Comes with a how-to card.', sizes: [['10 ft kit', 60], ['16 ft kit', 85]], colors: true },
  { id: 'cp', cat: 'extras', name: 'Premium Centerpieces', blurb: 'Three table centerpieces, made to match.', sizes: [['Set of 3', 135]], colors: true },
  { id: 'bd', cat: 'rent', name: 'Shimmer Backdrop', blurb: 'Shimmer wall on a frame. The photo spot.', sizes: [['With frame', 115]] },
  { id: 'hoop', cat: 'rent', name: 'Hoop Frame', blurb: 'A large round frame for your own draping, florals or balloons. Price is per day.', sizes: [['Daily rental', 110]] },
]

// About how tall an arch stands for its feet of balloons.
export const archTall = (ft: number) => Math.round((ft / 2.3) * 2) / 2
// Each extra color: $2 a foot, at least $20 (per column for columns).
export const colorFee = (ft: number) => Math.max(20, 2 * ft)

export type CartLine =
  | { kind: 'build'; id: BuildId; size: number; style: Style; colors: string[]; pair?: boolean }
  | { kind: 'fixed'; id: string; size: number; colors: string[]; qty: number }

export type PricedLine = { label: string; detail: string; price: number; rental: boolean; mustDeliver: boolean }

const cleanColors = (c: unknown, max: number) =>
  Array.isArray(c) ? Array.from(new Set(c.filter((x): x is string => typeof x === 'string' && COLORS.some(k => k.name === x)))).slice(0, max) : []

// Checks one cart line and prices it. Returns null for anything invalid.
export function priceLine(raw: unknown): PricedLine | null {
  if (!raw || typeof raw !== 'object') return null
  const l = raw as Record<string, unknown>
  if (l.kind === 'build') {
    const id = l.id as BuildId
    const b = BUILDS[id]
    if (!b) return null
    const sizeIdx = typeof l.size === 'number' ? l.size : -1
    const ft = b.sizes[sizeIdx]
    if (!ft) return null
    const style: Style = l.style === 'classic' ? 'classic' : 'organic'
    const colors = cleanColors(l.colors, MAX_COLORS)
    if (!colors.length) return null
    const extra = (colors.length - 1) * colorFee(ft)
    let price = ft * STYLE_RATE[style] + extra
    if (id === 'arch') price += ARCH_FRAME
    const pair = id === 'column' && l.pair !== false
    if (pair) price *= 2
    const sizeText = id === 'arch'
      ? `${b.sizeNames![sizeIdx]}, ${ft} ft of balloons (about ${archTall(ft)} ft tall)`
      : `${ft} ${b.unit}`
    const detail = [id === 'column' ? (pair ? 'Pair' : 'One') : '', sizeText, style === 'organic' ? 'Organic' : 'Classic', colors.join(', ')].filter(Boolean).join(' · ')
    return { label: b.name, detail, price, rental: false, mustDeliver: id === 'arch' && archTall(ft) > 8 }
  }
  if (l.kind === 'fixed') {
    const it = FIXED.find(f => f.id === l.id)
    if (!it) return null
    const s = it.sizes[typeof l.size === 'number' ? l.size : -1]
    if (!s) return null
    const qty = Math.max(1, Math.min(10, Math.round(Number(l.qty) || 1)))
    const colors = it.colors ? cleanColors(l.colors, MAX_COLORS) : []
    if (it.colors && !colors.length) return null
    const detail = [s[0], it.cat === 'rent' ? 'Rental' : '', qty > 1 ? `×${qty}` : '', colors.join(', ')].filter(Boolean).join(' · ')
    return { label: it.name, detail, price: s[1] * qty, rental: it.cat === 'rent', mustDeliver: false }
  }
  return null
}

// Rough driving miles from the studio (downtown Tucson) by ZIP code.
export const ZIPS: Record<string, [number, string]> = {
  '85701': [1, 'Downtown'], '85719': [3, 'University'], '85705': [4, 'Amphi'], '85716': [4, 'Midtown'], '85713': [4, 'South Tucson'],
  '85745': [4, 'West side'], '85724': [4, 'Midtown'], '85711': [6, 'Eastside'], '85712': [6, 'Eastside'], '85714': [6, 'South side'],
  '85706': [8, 'Airport'], '85718': [8, 'Foothills'], '85704': [9, 'Casas Adobes'], '85710': [9, 'Eastside'], '85746': [9, 'Southwest'],
  '85715': [10, 'Northeast'], '85741': [11, 'Northwest'], '85730': [12, 'Far east'], '85750': [13, 'Foothills east'], '85757': [13, 'Southwest'],
  '85748': [14, 'Far east'], '85742': [15, 'Northwest'], '85743': [16, 'Picture Rocks'], '85749': [16, 'Far northeast'], '85737': [18, 'Oro Valley'],
  '85747': [18, 'Rita Ranch'], '85629': [21, 'Sahuarita'], '85755': [22, 'Oro Valley'], '85641': [25, 'Vail'], '85658': [24, 'Marana'],
  '85653': [27, 'Marana'], '85614': [32, 'Green Valley'], '85739': [30, 'Catalina'],
}
// $40 up to 10 miles, $60 up to 20, farther Monica quotes (null).
export const deliveryFeeForMiles = (mi: number) => (mi <= 10 ? 40 : mi <= 20 ? 60 : null)
export function deliveryFor(zip: string): { miles: number; area: string; fee: number | null } | null {
  const z = ZIPS[zip]
  return z ? { miles: z[0], area: z[1], fee: deliveryFeeForMiles(z[0]) } : null
}

export const TIME_WINDOWS = ['Morning', 'Afternoon', 'Evening'] as const
export const WINDOW_TIMES: Record<string, string[]> = {
  Morning: ['9:00 AM', '9:30 AM', '10:00 AM', '10:30 AM', '11:00 AM'],
  Afternoon: ['12:00 PM', '1:00 PM', '2:00 PM', '3:00 PM', '4:00 PM'],
  Evening: ['5:00 PM', '5:30 PM', '6:00 PM', '6:30 PM', '7:00 PM'],
}
