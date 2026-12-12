// Drawings for the Grab & Go shop. Everything is built from our own constants
// (sizes, the fixed color list), never from what a visitor types.
import { COLORS, type BuildId, type Style } from '@/lib/grabAndGo'

const hex = (n: string) => COLORS.find(c => c.name === n)?.hex ?? '#FFFFFF'

// To-scale scene: 15px per foot, ground at y=222, a 5½ ft person for size.
export function scene(kind: BuildId, ft: number, style: Style, colors: string[], pair = true) {
  const PX = 15, G = 222, W = 360
  const c = colors.length ? colors.map(hex) : ['#5BBFBF', '#FFFFFF']
  let s = 1
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647
  const B = (x: number, y: number, r: number, col: string) =>
    `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="${col}" stroke="rgba(13,15,15,.28)" stroke-width="1"/><ellipse cx="${(x - r * 0.35).toFixed(1)}" cy="${(y - r * 0.4).toFixed(1)}" rx="${(r * 0.22).toFixed(1)}" ry="${(r * 0.14).toFixed(1)}" fill="#fff" opacity=".6"/>`
  const along = (pts: [number, number][]) => pts.map((p, i) => style === 'organic'
    ? B(p[0] + (rnd() - 0.5) * 10, p[1] + (rnd() - 0.5) * 10, 3 + rnd() * 8, c[Math.floor(rnd() * c.length)])
    : B(p[0] + (i % 2 ? 4 : -4), p[1], 7.5, c[i % c.length])).join('')
  let g = `<line x1="0" y1="${G}" x2="${W}" y2="${G}" stroke="#BFD9D6"/>`
  if (kind === 'garland') {
    const L = ft * PX, x0 = (W - 30 - L) / 2, n = Math.round(L / (style === 'organic' ? 3.2 : 6.5))
    const pts: [number, number][] = []
    for (let i = 0; i <= n; i++) { const t = i / n; pts.push([x0 + t * L, 70 + 26 * Math.sin(Math.PI * t)]) }
    g += `<line x1="${x0 - 6}" y1="66" x2="${x0 + L + 6}" y2="66" stroke="#BFD9D6" stroke-dasharray="3 5"/>` + along(pts)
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
  return `<svg viewBox="0 0 ${W} 240" preserveAspectRatio="xMidYMax meet" role="img" aria-label="Drawn to scale">${g}</svg>`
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
  if (id === 'mq') { g += `<path d="M46 38 L66 22 L76 22 L76 102 L58 102 L58 46 L46 52 Z" fill="#fff" ${st}/>`; for (let y = 34; y <= 94; y += 12) g += `<circle cx="67" cy="${y}" r="3" fill="${L}"/>` }
  if (id === 'bd') { g += `<path d="M26 108 L30 18 L90 18 L94 108" ${st}/>`; for (let r = 0; r < 6; r++) for (let k = 0; k < 5; k++) g += `<rect x="${34 + k * 11}" y="${24 + r * 13}" width="8" height="9" rx="1.5" fill="${(r * 5 + k) % 3 ? '#fff' : '#E3F3F2'}" stroke="${T}" stroke-width="1.2"/>` }
  if (id === 'hoop') g += `<circle cx="60" cy="54" r="38" ${st}/><path d="M60 92v14M40 108h40" ${st}/>`
  if (id === 'done') { const b: [number, number, number][] = [[46, 40, 15], [72, 34, 15], [60, 58, 14], [86, 56, 13], [34, 62, 12]]; for (const [x, y, r] of b) g += `<path d="M${x} ${y + r * 1.15}q4 20 14 ${86 - y - r * 1.15}" ${st} stroke-width="1.4"/>`; for (const a of b) g += ball(...a); g += `<rect x="52" y="86" width="20" height="18" rx="5" fill="#fff" ${st}/>` }
  return `<svg viewBox="0 0 120 120" role="img" aria-hidden="true">${g}</svg>`
}
