'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Home, Images, FolderOpen, FileText, CalendarDays, Inbox } from 'lucide-react'

const TABS = [
  { label: 'Home',      href: '/studio',           icon: Home },
  { label: 'Leads',     href: '/studio/leads',      icon: Inbox },
  { label: 'My Work',   href: '/studio/media',      icon: Images },
  { label: 'Schedule',  href: '/studio/schedule',   icon: CalendarDays },
  { label: 'Galleries', href: '/studio/galleries',  icon: FolderOpen },
  { label: 'Estimates', href: '/studio/estimates',  icon: FileText },
]

export default function StudioNav() {
  const pathname = usePathname()
  return (
    <div className="studio-tabs" style={{
      position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 40,
      background: 'rgba(var(--s-bg-rgb), 0.98)',
      backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)',
      borderTop: '1px solid rgba(var(--s-fg), 0.1)',
      paddingBottom: 'env(safe-area-inset-bottom, 16px)',
    }}>
      <div style={{ maxWidth: '600px', margin: '0 auto', display: 'flex' }}>
        {TABS.map(({ label, href, icon: Icon }) => {
          const active = href === '/studio'
            ? pathname === '/studio'
            : pathname?.startsWith(href) ?? false
          return (
            <Link key={href} href={href} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '4px', padding: '10px 0', textDecoration: 'none' }}>
              <div style={{ width: '44px', height: '28px', borderRadius: '14px', background: active ? 'rgba(91,191,191,0.15)' : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'background 0.15s' }}>
                <Icon size={18} style={{ color: active ? 'var(--s-accent)' : 'rgba(var(--s-fg), 0.35)' }} />
              </div>
              <span style={{ fontSize: '10px', fontWeight: 600, color: active ? 'var(--s-accent)' : 'rgba(var(--s-fg), 0.35)', letterSpacing: '0.01em', whiteSpace: 'nowrap' }}>{label}</span>
            </Link>
          )
        })}
      </div>
    </div>
  )
}
