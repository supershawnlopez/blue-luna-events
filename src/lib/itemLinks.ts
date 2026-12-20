// Links on estimate lines (2026-12-20, Shawn + team).
// Monica can put one link on any line (an Amazon item, a venue, a vendor).
// She picks how the client sees it:
//   'button'  = "View on Amazon ↗" pill (the address never shows)
//   'text'    = a small underlined "amazon.com" link
//   'private' = only Monica sees it in Studio (the default)
// One place for the rules, used by Studio, the client page, the PDF and the server.

export type LinkShow = 'button' | 'text' | 'private'

export const LINK_SHOW_OPTIONS: { id: LinkShow; label: string }[] = [
  { id: 'button', label: 'Button' },
  { id: 'text', label: 'Text link' },
  { id: 'private', label: 'Only me' },
]

// Well-known stores get their real name; anything else shows its web address.
const STORES: [RegExp, string][] = [
  [/(^|\.)(amazon\.[a-z.]+|a\.co|amzn\.to|amzn\.com)$/, 'Amazon'],
  [/(^|\.)target\.com$/, 'Target'],
  [/(^|\.)walmart\.com$/, 'Walmart'],
  [/(^|\.)etsy\.com$/, 'Etsy'],
  [/(^|\.)temu\.com$/, 'Temu'],
  [/(^|\.)shein\.com$/, 'Shein'],
  [/(^|\.)hobbylobby\.com$/, 'Hobby Lobby'],
  [/(^|\.)michaels\.com$/, "Michaels"],
  [/(^|\.)partycity\.com$/, 'Party City'],
  [/(^|\.)homedepot\.com$/, 'Home Depot'],
  [/(^|\.)lowes\.com$/, "Lowe's"],
  [/(^|\.)ikea\.com$/, 'IKEA'],
  [/(^|\.)wayfair\.com$/, 'Wayfair'],
  [/(^|\.)costco\.com$/, 'Costco'],
  [/(^|\.)dollartree\.com$/, 'Dollar Tree'],
  [/(^|\.)ebay\.com$/, 'eBay'],
  [/(^|\.)pinterest\.[a-z.]+$|(^|\.)pin\.it$/, 'Pinterest'],
  [/(^|\.)instagram\.com$/, 'Instagram'],
  [/(^|\.)(facebook\.com|fb\.com|fb\.me)$/, 'Facebook'],
  [/(^|\.)google\.[a-z.]+$|(^|\.)goo\.gl$/, 'Google'],
]

// Clean up whatever she pasted: adds https:// when missing, refuses anything
// that isn't a web address (so nothing odd can be clicked on the client page).
export function normalizeLink(raw: unknown): string | null {
  let s = String(raw ?? '').trim()
  if (!s) return null
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = 'https://' + s.replace(/^\/+/, '')
  try {
    const u = new URL(s)
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null
    if (!u.hostname.includes('.')) return null
    return u.toString()
  } catch {
    return null
  }
}

export function linkHost(url: string): string {
  try { return new URL(url).hostname.replace(/^www\./, '').toLowerCase() } catch { return '' }
}

// "Amazon", "Facebook Marketplace", or the bare address ("loewshotels.com").
export function linkStoreName(url: string): string {
  const host = linkHost(url)
  if (!host) return 'link'
  let path = ''
  try { path = new URL(url).pathname } catch { /* no path */ }
  if (/(^|\.)(facebook\.com|fb\.com)$/.test(host) && path.startsWith('/marketplace')) return 'Facebook Marketplace'
  for (const [re, name] of STORES) if (re.test(host)) return name
  return host
}

// The words on the client's button / text link.
export function linkButtonText(url: string): string {
  const name = linkStoreName(url)
  return name.includes('.') ? `Visit ${name}` : `View on ${name}`
}
export function linkTextLabel(url: string): string {
  const name = linkStoreName(url)
  return name.includes('.') ? name : `${name} · see it`
}

export function linkShowOf(item: { link?: string | null; linkShow?: string | null }): LinkShow {
  const v = item.linkShow
  return v === 'button' || v === 'text' ? v : 'private'
}

// What the client may see: the link only when Monica chose to show it.
export function clientLink(item: { link?: string | null; linkShow?: string | null }): { url: string; show: 'button' | 'text' } | null {
  const url = normalizeLink(item.link)
  const show = linkShowOf(item)
  if (!url || show === 'private') return null
  return { url, show }
}

// Pasted descriptions like "…title…\n\nLink: https://a.co/d/xyz".
// Finds the first web address in the text, returns it plus the text without
// it (and without a leftover "Link:" label). Used by "Move links".
const URL_RE = /(https?:\/\/[^\s<>"')]+)/i
export function splitLinkFromText(text: string | null | undefined): { text: string; link: string | null } {
  const s = String(text ?? '')
  const m = s.match(URL_RE)
  if (!m) return { text: s, link: null }
  const link = normalizeLink(m[1].replace(/[.,;]+$/, ''))
  if (!link) return { text: s, link: null }
  const cleaned = s
    .replace(m[0], '')
    .split('\n')
    .filter(line => !/^\s*(link|url|website)\s*:?\s*$/i.test(line))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return { text: cleaned, link }
}

// Before items leave the server for the client: drop any link Monica kept to
// herself, so it isn't even in the page's data.
export function itemsForClient<T extends { link?: string | null; linkShow?: string | null }>(items: T[] | null | undefined): T[] {
  return (items ?? []).map(it => {
    if (!('link' in it) && !('linkShow' in it)) return it
    const shown = clientLink(it)
    const { link: _l, linkShow: _s, ...rest } = it
    return (shown ? { ...rest, link: shown.url, linkShow: shown.show } : rest) as T
  })
}
