'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import {
  Home, Inbox, Users, FileText, CalendarDays, Images, FolderOpen, Tag, Mail,
  Presentation, TrendingUp, Moon, PanelLeft, SunMedium, Contrast, ShoppingBag,
} from 'lucide-react'

// Studio's frame: a sidebar on iPad and computers (collapsible, drag to
// resize, remembered per device) and the phone's bottom tab bar (StudioNav,
// rendered by each page) below 701px. Approved by Shawn 2026-12-12.

const MAIN = [
  { label: 'Home', href: '/studio', icon: Home },
  { label: 'Leads', href: '/studio/leads', icon: Inbox },
  { label: 'Clients', href: '/studio/contacts', icon: Users },
  { label: 'Estimates', href: '/studio/estimates', icon: FileText },
  { label: 'Grab & Go', href: '/studio/grab-and-go', icon: ShoppingBag },
  { label: 'Schedule', href: '/studio/schedule', icon: CalendarDays },
  { label: 'My Work', href: '/studio/media', icon: Images },
  { label: 'Galleries', href: '/studio/galleries', icon: FolderOpen },
]
const MORE = [
  { label: 'Price List', href: '/studio/catalog', icon: Tag },
  { label: 'Email Templates', href: '/studio/templates', icon: Mail },
  { label: 'Proposals', href: '/studio/proposals', icon: Presentation },
  { label: 'Traffic', href: '/studio/analytics', icon: TrendingUp },
]

const MINI = 72
const MIN_WIDE = 200
const MAX_W = 340
const KEY_W = 'bl-studio-sidew'
const KEY_WIDE = 'bl-studio-sidew-wide'
export const KEY_MODE = 'bl-studio-mode'

export type Mode = 'auto' | 'light' | 'dark'

function read(key: string): string | null {
  try { return localStorage.getItem(key) } catch { return null }
}
function write(key: string, value: string) {
  try { localStorage.setItem(key, value) } catch { /* private mode: still works for this visit */ }
}

/** Runs before the page paints (see layout) so there is no flash of the wrong theme or width. */
export const FRAME_BOOT_SCRIPT = `(function(){try{
var d=document.documentElement,m=localStorage.getItem('${KEY_MODE}');
if(m==='light'||m==='dark')d.setAttribute('data-smode',m);else d.removeAttribute('data-smode');
var w=parseInt(localStorage.getItem('${KEY_W}')||'',10);
if(!w)w=window.innerWidth>=1024?236:${MINI};
d.style.setProperty('--sw',w+'px');if(w<=${MINI})d.classList.add('s-mini');else d.classList.remove('s-mini');
}catch(e){}})();`

function applyThemeColor() {
  const meta = document.querySelector('meta[name="theme-color"]')
  const root = document.getElementById('studio-root')
  if (meta && root) meta.setAttribute('content', getComputedStyle(root).getPropertyValue('--s-bg').trim() || '#0D0F0F')
}

export function getMode(): Mode {
  const m = read(KEY_MODE)
  return m === 'light' || m === 'dark' ? m : 'auto'
}

export function setMode(mode: Mode) {
  const d = document.documentElement
  if (mode === 'auto') d.removeAttribute('data-smode')
  else d.setAttribute('data-smode', mode)
  write(KEY_MODE, mode)
  applyThemeColor()
  window.dispatchEvent(new Event('bl-studio-mode'))
}

/** Auto / Light / Dark. Used in the sidebar and on Studio Home. */
export function AppearanceSwitch() {
  const [mode, setLocal] = useState<Mode>('auto')
  useEffect(() => {
    setLocal(getMode())
    const sync = () => setLocal(getMode())
    window.addEventListener('bl-studio-mode', sync)
    return () => window.removeEventListener('bl-studio-mode', sync)
  }, [])
  const opts: { id: Mode; label: string; Icon: typeof Moon }[] = [
    { id: 'auto', label: 'Auto', Icon: Contrast },
    { id: 'light', label: 'Light', Icon: SunMedium },
    { id: 'dark', label: 'Dark', Icon: Moon },
  ]
  return (
    <div className="s-seg" role="radiogroup" aria-label="Appearance">
      {opts.map(({ id, label, Icon }) => (
        <button key={id} type="button" role="radio" aria-checked={mode === id} title={label}
          className={mode === id ? 'on' : ''} onClick={() => { setMode(id); setLocal(id) }}>
          <Icon size={15} /><span className="tx">{label}</span>
        </button>
      ))}
    </div>
  )
}

function isActive(pathname: string, href: string) {
  if (href === '/studio') return pathname === '/studio'
  return pathname === href || pathname.startsWith(href + '/')
}

export default function StudioFrame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? ''
  const showSide = !pathname.startsWith('/studio/login')
  const [mini, setMini] = useState(false)
  const lastWide = useRef(236)
  const [dragging, setDragging] = useState(false)

  useEffect(() => {
    const d = document.documentElement
    setMini(d.classList.contains('s-mini'))
    lastWide.current = Number(read(KEY_WIDE)) || 236
    applyThemeColor()
    // Follow the device when on Auto.
    const mq = window.matchMedia('(prefers-color-scheme: light)')
    const onChange = () => applyThemeColor()
    mq.addEventListener?.('change', onChange)
    return () => mq.removeEventListener?.('change', onChange)
  }, [])

  function applyWidth(w: number, save: boolean) {
    const d = document.documentElement
    const isMini = w <= MINI
    d.style.setProperty('--sw', `${w}px`)
    d.classList.toggle('s-mini', isMini)
    setMini(isMini)
    if (!isMini) lastWide.current = w
    if (save) { write(KEY_W, String(w)); write(KEY_WIDE, String(lastWide.current)) }
  }

  function toggle() {
    applyWidth(mini ? lastWide.current : MINI, true)
  }

  function startDrag(e: ReactPointerEvent<HTMLDivElement>) {
    e.preventDefault()
    const grip = e.currentTarget
    grip.setPointerCapture(e.pointerId)
    setDragging(true)
    document.documentElement.classList.add('s-dragging')
    const wideBefore = lastWide.current
    let w = MINI
    const move = (ev: PointerEvent) => {
      const x = Math.min(MAX_W, Math.max(MINI, ev.clientX))
      w = x < 130 ? MINI : Math.max(MIN_WIDE, x)
      applyWidth(w, false)
    }
    const up = () => {
      setDragging(false)
      document.documentElement.classList.remove('s-dragging')
      grip.removeEventListener('pointermove', move)
      grip.removeEventListener('pointerup', up)
      grip.removeEventListener('pointercancel', up)
      // Collapsed by dragging: reopening goes back to the width she had before.
      if (w <= MINI) lastWide.current = wideBefore
      applyWidth(w, true)
    }
    grip.addEventListener('pointermove', move)
    grip.addEventListener('pointerup', up)
    grip.addEventListener('pointercancel', up)
  }

  const link = ({ label, href, icon: Icon }: { label: string; href: string; icon: typeof Home }) => {
    const on = isActive(pathname, href)
    return (
      <Link key={href} href={href} className={`s-nav${on ? ' on' : ''}`} title={label} aria-current={on ? 'page' : undefined}>
        <Icon size={18} strokeWidth={1.8} /><span>{label}</span>
      </Link>
    )
  }

  return (
    <>
      {showSide && (
        <>
          <nav className="studio-side" aria-label="Studio">
            <div className="s-head">
              <Link href="/studio" className="s-brand" title="Studio Home">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="s-moon" src="/images/logo-moon.png" alt="" />
                <span className="s-logo"><i role="img" aria-label="Blue Luna Events" /><small>Studio</small></span>
              </Link>
              <button type="button" className="s-ibtn" onClick={toggle}
                title={mini ? 'Expand sidebar' : 'Collapse sidebar'} aria-label={mini ? 'Expand sidebar' : 'Collapse sidebar'}>
                <PanelLeft size={18} strokeWidth={1.8} />
              </button>
            </div>
            {MAIN.map(link)}
            <div className="s-group">More</div>
            {MORE.map(link)}
            <div className="s-grow" />
            <div className="s-lbl">Appearance</div>
            <AppearanceSwitch />
          </nav>
          <div className={`studio-grip${dragging ? ' drag' : ''}`} onPointerDown={startDrag}
            onDoubleClick={toggle} title="Drag to resize · double-click to collapse" role="separator" aria-orientation="vertical" />
        </>
      )}
      <div className={`studio-main${showSide ? ' with-side' : ''}`}>{children}</div>
    </>
  )
}
