// Drawings for the Grab & Go shop. Everything is built from our own constants
// (sizes, the fixed color list), never from what a visitor types.
import { COLORS, type BuildId, type Style } from '@/lib/grabAndGo'

const hex = (n: string) => COLORS.find(c => c.name === n)?.hex ?? '#FFFFFF'

// A color mixed toward black (k = 0..1), for the shaded side of a balloon.
function shade(h: string, k: number) {
  const n = parseInt(h.slice(1), 16)
  const f = (v: number) => Math.round(v * (1 - k)).toString(16).padStart(2, '0')
  return '#' + f(n >> 16) + f((n >> 8) & 255) + f(n & 255)
}

// The garland's shape: up from the floor, over the top, curling down at the end.
// A cubic curve in "unit" space (x right, y up), sampled and scaled so its
// length matches the garland's real length.
const GARLAND: [number, number][] = [[0, 0], [-0.08, 0.8], [0.32, 1.05], [0.78, 0.68]]
function garlandPath(L: number, step: number) {
  const at = (t: number) => {
    const u = 1 - t, [a, b, c, d] = GARLAND
    return [0, 1].map(k => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k]) as [number, number]
  }
  const fine = Array.from({ length: 201 }, (_, i) => at(i / 200))
  let unit = 0
  for (let i = 1; i < fine.length; i++) unit += Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1])
  const k = L / unit
  // Even spacing along the curve, with the direction at each point.
  const pts: { x: number; y: number; nx: number; ny: number; t: number }[] = []
  let acc = 0, next = 0
  for (let i = 1; i < fine.length; i++) {
    const dx = (fine[i][0] - fine[i - 1][0]) * k, dy = (fine[i][1] - fine[i - 1][1]) * k, seg = Math.hypot(dx, dy)
    while (next <= acc + seg) {
      const f = (next - acc) / seg
      pts.push({ x: (fine[i - 1][0] * k) + dx * f, y: (fine[i - 1][1] * k) + dy * f, nx: -dy / seg, ny: dx / seg, t: next / L })
      next += step
    }
    acc += seg
  }
  return pts
}

// To-scale scene: 15px per foot, ground at y=222, a 5½ ft person for size.
export function scene(kind: BuildId, ft: number, style: Style, colors: string[], pair = true) {
  const PX = 15, G = 222, W = 360
  const c = colors.length ? colors.map(hex) : ['#5BBFBF', '#FFFFFF']
  let s = 1
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647
  // Shiny balloons: a soft gradient per color (light upper-left, darker edge)
  // plus a small white shine. Gradient ids come from the inputs so they stay
  // the same on the server and in the browser.
  const id = `gg${kind[0]}${style[0]}${ft}`
  const defs = c.map((h, i) => `<radialGradient id="${id}${i}" cx=".36" cy=".32" r=".78"><stop offset="0" stop-color="#fff" stop-opacity=".7"/><stop offset=".3" stop-color="${h}"/><stop offset="1" stop-color="${shade(h, 0.28)}"/></radialGradient>`).join('')
  const B = (x: number, y: number, r: number, col: string) => {
    const i = Math.max(0, c.indexOf(col))
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="url(#${id}${i})" stroke="rgba(13,15,15,.22)" stroke-width=".8"/><ellipse cx="${(x - r * 0.38).toFixed(1)}" cy="${(y - r * 0.42).toFixed(1)}" rx="${(r * 0.2).toFixed(1)}" ry="${(r * 0.12).toFixed(1)}" transform="rotate(-35 ${(x - r * 0.38).toFixed(1)} ${(y - r * 0.42).toFixed(1)})" fill="#fff" opacity=".85"/>`
  }
  const along = (pts: [number, number][]) => pts.map((p, i) => style === 'organic'
    ? B(p[0] + (rnd() - 0.5) * 10, p[1] + (rnd() - 0.5) * 10, 3 + rnd() * 8, c[Math.floor(rnd() * c.length)])
    : B(p[0] + (i % 2 ? 4 : -4), p[1], 7.5, c[i % c.length])).join('')
  let g = `<line x1="0" y1="${G}" x2="${W}" y2="${G}" stroke="#BFD9D6"/>`
  if (kind === 'garland') {
    // Up from the floor and over, centered left of the person. Organic is full
    // at the base and tapers to the tip, mixed sizes; classic is an even
    // twist of same-size balloons.
    const L = ft * PX, path = garlandPath(L, style === 'organic' ? 3 : 7)
    const xs = path.map(p => p.x), mid = (Math.min(...xs) + Math.max(...xs)) / 2
    const X = (x: number) => 150 + x - mid, Y = (y: number) => G - 8 - y
    if (style === 'organic') {
      for (const p of path) {
        const big = 14 - 8 * p.t
        for (let k = 0; k < 3; k++) {
          const off = (rnd() - 0.5) * big * 1.8
          g += B(X(p.x + p.nx * off), Y(p.y + p.ny * off), big * (0.4 + rnd() * 0.65), c[Math.floor(rnd() * c.length)])
        }
        if (rnd() < 0.25) g += B(X(p.x + p.nx * big * (rnd() < 0.5 ? 1 : -1)), Y(p.y + p.ny * big * (rnd() < 0.5 ? 1 : -1)), 2.5 + rnd() * 2, c[Math.floor(rnd() * c.length)])
      }
    } else {
      path.forEach((p, i) => {
        for (const side of [-1, 1]) g += B(X(p.x + p.nx * 4.5 * side), Y(p.y + p.ny * 4.5 * side), 6.5, c[(i * 2 + (side > 0 ? 1 : 0)) % c.length])
      })
    }
  }
  if (kind === 'arch') {
    const h = ft * PX, a = Math.max(52, h * 0.5), cx = 150, n = Math.round((Math.PI * (a + h)) / 2 / (style === 'organic' ? 3.4 : 7))
    const pts: [number, number][] = []
    for (let i = 0; i <= n; i++) { const t = (Math.PI * i) / n; pts.push([cx - a * Math.cos(t), G - 6 - h * Math.sin(t)]) }
    if (style === 'organic') for (let i = 0; i <= n; i += 2) { const t = (Math.PI * i) / n; pts.push([cx - (a - 6) * Math.cos(t), G - 6 - (h - 6) * Math.sin(t)]) }
    g += along(pts)
  }
  if (kind === 'column') {
    for (const x of pair ? [95, 205] : [150]) {
      const h = ft * PX
      g += `<rect x="${x - 16}" y="${G - 8}" width="32" height="8" rx="2" fill="#fff" stroke="#9FBFBC"/>`
      if (style === 'organic') {
        const n = Math.round(h / 2.2)
        for (let i = 0; i < n; i++) g += B(x + (rnd() - 0.5) * 20, G - 14 - (i * (h - 22)) / n, 4 + rnd() * 8, c[Math.floor(rnd() * c.length)])
      } else {
        const n = Math.round((h - 14) / 10)
        for (let i = 0; i < n; i++) g += B(x - 7, G - 14 - i * 10, 8, c[i % c.length]) + B(x + 7, G - 14 - i * 10, 8, c[(i + 1) % c.length])
      }
      g += B(x, G - h - 4, 11, c[0])
    }
  }
  const ph = 5.5 * PX, px = 330
  g += `<g fill="none" stroke="#7D8A8A" stroke-width="2" stroke-linecap="round"><circle cx="${px}" cy="${G - ph + 7}" r="7"/><path d="M${px} ${G - ph + 14}v${ph * 0.45}M${px} ${G - ph + 14 + ph * 0.45}l-8 ${ph * 0.42}M${px} ${G - ph + 14 + ph * 0.45}l8 ${ph * 0.42}M${px - 12} ${G - ph + 34}h24"/></g>`
  return `<svg viewBox="0 0 ${W} 240" preserveAspectRatio="xMidYMax meet" role="img" aria-label="Drawn to scale"><defs>${defs}</defs>${g}</svg>`
}

// Small card version (no person, cropped close).
export function thumb(kind: BuildId) {
  const ft = kind === 'garland' ? 8 : kind === 'arch' ? 7 : 5
  return scene(kind, ft, 'organic', ['Teal', 'White', 'Gold'], kind === 'column')
    .replace(/<g fill="none" stroke="#7D8A8A"[\s\S]*?<\/g>/, '')
    .replace('viewBox="0 0 360 240"', 'viewBox="20 60 330 170"')
}

// Teal line drawings for extras and rentals.
export function lineArt(id: string) {
  const T = '#3A8F8F', L = '#8DD4D4', st = `fill="none" stroke="${T}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"`
  const ball = (x: number, y: number, r: number) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 1.15}" fill="#fff" ${st}/><path d="M${x - r * 0.45} ${y - r * 0.5}q${r * 0.2} -${r * 0.35} ${r * 0.5} -${r * 0.4}" stroke="${L}" stroke-width="2.2" fill="none" stroke-linecap="round"/>`
  let g = ''
  if (id === 'kit') { g += `<path d="M34 40h52l6 64H28z" fill="#fff" ${st}/><path d="M48 40q0-14 12-14t12 14" ${st}/>`; for (const [x, y] of [[46, 64], [60, 72], [74, 62], [54, 88], [70, 90]]) g += `<ellipse cx="${x}" cy="${y}" rx="6" ry="8" fill="${L}" opacity=".7"/>` }
  if (id === 'cp') for (const [x, y] of [[28, 72], [60, 60], [92, 72]]) g += `<path d="M${x - 8} ${y + 20}h16l-3 16h-10z" fill="#fff" ${st}/><path d="M${x} ${y + 6}v14" ${st} stroke-width="1.4"/>` + ball(x - 6, y - 6, 7) + ball(x + 6, y - 8, 7) + ball(x, y + 2, 6)
  if (id === 'bd') { g += `<path d="M26 108 L30 18 L90 18 L94 108" ${st}/>`; for (let r = 0; r < 6; r++) for (let k = 0; k < 5; k++) g += `<rect x="${34 + k * 11}" y="${24 + r * 13}" width="8" height="9" rx="1.5" fill="${(r * 5 + k) % 3 ? '#fff' : '#E3F3F2'}" stroke="${T}" stroke-width="1.2"/>` }
  if (id === 'hoop') g += `<circle cx="60" cy="54" r="38" ${st}/><path d="M60 92v14M40 108h40" ${st}/>`
  if (id === 'done') { const b: [number, number, number][] = [[46, 40, 15], [72, 34, 15], [60, 58, 14], [86, 56, 13], [34, 62, 12]]; for (const [x, y, r] of b) g += `<path d="M${x} ${y + r * 1.15}q4 20 14 ${86 - y - r * 1.15}" ${st} stroke-width="1.4"/>`; for (const a of b) g += ball(...a); g += `<rect x="52" y="86" width="20" height="18" rx="5" fill="#fff" ${st}/>` }
  return `<svg viewBox="0 0 120 120" role="img" aria-hidden="true">${g}</svg>`
}
