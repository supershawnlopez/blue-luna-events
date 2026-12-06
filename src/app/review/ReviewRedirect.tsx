'use client'

import { useEffect, useState } from 'react'
import { SITE_CONFIG } from '@/lib/config'

// The page a client lands on from Monica's text. It matches the website
// (white, teal, Cormorant headings) and opens Google's "Rate & review" box
// on its own. If a phone blocks the jump, Monica's thank-you and one big
// button are already there. Fluid sizes: iPhone SE → iPad → desktop.
export default function ReviewRedirect({ slug }: { slug?: string }) {
  const [showButton, setShowButton] = useState(false)

  useEffect(() => {
    try {
      const body = JSON.stringify({ slug: slug ?? null })
      if (!navigator.sendBeacon?.('/api/review/open', new Blob([body], { type: 'application/json' }))) {
        fetch('/api/review/open', { method: 'POST', body, headers: { 'Content-Type': 'application/json' }, keepalive: true }).catch(() => {})
      }
    } catch { /* counting opens is best-effort; never block the review */ }
    const go = setTimeout(() => window.location.replace(SITE_CONFIG.googleReviewUrl), 600)
    const fallback = setTimeout(() => setShowButton(true), 2500)
    return () => { clearTimeout(go); clearTimeout(fallback) }
  }, [slug])

  return (
    <div style={{
      minHeight: '100dvh', background: 'linear-gradient(180deg, #FFFFFF 0%, #F3FAFA 100%)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      padding: 'max(32px, env(safe-area-inset-top)) clamp(20px, 6vw, 48px) max(32px, env(safe-area-inset-bottom))',
      boxSizing: 'border-box',
    }}>
      <div style={{ width: '100%', maxWidth: '440px', textAlign: 'center' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/logo-color.png" alt="Blue Luna Events" style={{ width: 'clamp(150px, 45vw, 210px)', height: 'auto', margin: '0 auto clamp(28px, 6vw, 40px)', display: 'block' }} />
        <p className="font-display" style={{ fontStyle: 'italic', fontSize: 'clamp(2rem, 8.5vw, 2.75rem)', lineHeight: 1.08, color: '#0D0F0F', margin: 0 }}>
          Thank you for
        </p>
        <p className="font-display" style={{ fontStyle: 'italic', fontSize: 'clamp(2rem, 8.5vw, 2.75rem)', lineHeight: 1.08, color: '#3A9E9E', margin: '0 0 clamp(14px, 4vw, 20px)' }}>
          celebrating with us
        </p>
        <p aria-hidden style={{ color: '#C9A96E', fontSize: 'clamp(1.2rem, 5vw, 1.5rem)', letterSpacing: '0.18em', margin: '0 0 clamp(14px, 4vw, 20px)' }}>★★★★★</p>
        <p style={{ fontFamily: 'Inter, sans-serif', fontSize: 'clamp(0.92rem, 3.8vw, 1rem)', color: '#6B7280', lineHeight: 1.6, margin: '0 auto clamp(26px, 6vw, 34px)', maxWidth: '340px' }}>
          {showButton ? 'Tap below to leave a quick review. It means the world to me.' : 'Opening Google so you can leave a quick review…'}
          <br /><span style={{ fontStyle: 'italic' }}>— Monica</span>
        </p>
        <a href={SITE_CONFIG.googleReviewUrl} className="btn-primary"
          style={{ width: '100%', maxWidth: '320px', minHeight: '54px', fontSize: '0.98rem', borderRadius: '999px', boxSizing: 'border-box', opacity: showButton ? 1 : 0.85 }}>
          Leave a Google review
        </a>
      </div>
    </div>
  )
}
