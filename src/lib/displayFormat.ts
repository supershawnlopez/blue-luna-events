// How dates and phone numbers read on client-facing pages (estimate page, PDF).

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

// "2027-05-29" -> "Saturday, May 29, 2027". Read as a calendar day, never shifted by time zone.
export function formatEventDate(value?: string | null): string {
  if (!value) return ''
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  if (!m) return value
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const day = new Date(Date.UTC(y, mo - 1, d)).getUTCDay()
  return `${DAYS[day]}, ${MONTHS[mo - 1]} ${d}, ${y}`
}

// "7033383735" / "+1 703-338-3735" -> "(703) 338-3735". Anything else is left as typed.
export function formatPhone(value?: string | null): string {
  if (!value) return ''
  let digits = value.replace(/\D/g, '')
  if (digits.length === 11 && digits.startsWith('1')) digits = digits.slice(1)
  if (digits.length !== 10) return value
  return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`
}
