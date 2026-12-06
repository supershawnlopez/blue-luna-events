// Pretty, personal review links (Shawn + team, 2026-12-06):
//   bluelunaevents.com/review/donna  →  instantly opens Google's "Rate & review" box
// The page exists so iMessage shows a beautiful preview card (Monica's photo,
// "Thank you for celebrating with us") instead of a raw Google link, and so
// Studio can see who opened it.
export const REVIEW_HOST = 'bluelunaevents.com'

export function reviewPath(slug?: string | null) {
  return slug ? `/review/${slug}` : '/review'
}

export function reviewLinkText(slug?: string | null) {
  return `${REVIEW_HOST}${reviewPath(slug)}`
}

// "Donna Larkin" → "donna"; adds the last-name initial, then a number, only if taken.
export function slugCandidates(name: string): string[] {
  const parts = name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z\s-]/g, '').trim().split(/\s+/).filter(Boolean)
  const first = parts[0] || 'thanks'
  const last = parts.length > 1 ? parts[parts.length - 1] : ''
  const base = [first, last ? `${first}-${last[0]}` : null, last ? `${first}-${last}` : null].filter(Boolean) as string[]
  for (let i = 2; i <= 50; i++) base.push(`${first}-${i}`)
  return base
}

// Messages app link with the text already typed. iPhone/Mac use "&body=",
// Android uses "?body=".
export function smsHref(phone: string, body: string, ua = typeof navigator !== 'undefined' ? navigator.userAgent : '') {
  const digits = phone.replace(/\D/g, '')
  const to = digits.length === 10 ? `+1${digits}` : digits.length === 11 && digits.startsWith('1') ? `+${digits}` : digits
  const sep = /iPhone|iPad|iPod|Macintosh/i.test(ua) ? '&' : '?'
  return `sms:${to}${sep}body=${encodeURIComponent(body)}`
}

// Fill a text template. Unknown fill-ins fall back to warm general wording.
export function fillText(template: string, v: { name?: string; event?: string; reviewLink?: string; shareLink?: string }) {
  const first = (v.name ?? '').trim().split(/\s+/)[0] || 'there'
  return template
    .replace(/\{\{\s*name\s*\}\}/gi, first)
    .replace(/\{\{\s*event\s*\}\}/gi, v.event || 'celebration')
    .replace(/\{\{\s*review_link\s*\}\}/gi, v.reviewLink || reviewLinkText())
    .replace(/\{\{\s*share_link\s*\}\}/gi, v.shareLink || `${REVIEW_HOST}/event-questionnaire`)
}
