import type { Metadata, Viewport } from 'next'
import PwaRegister from '@/components/studio/PwaRegister'
import StayCurrent from '@/components/studio/StayCurrent'
import StudioFrame, { FRAME_BOOT_SCRIPT } from '@/components/studio/StudioFrame'
import './studio.css'

// Scoped to this layout on purpose — everything here only applies under
// /studio, so installing "Blue Luna Studio" to a home screen never touches
// or shows up as an option on the public marketing site.
export const metadata: Metadata = {
  title: 'Blue Luna Studio',
  robots: { index: false, follow: false },
  manifest: '/studio-manifest.json',
  appleWebApp: {
    capable: true,
    title: 'BL Studio',
    statusBarStyle: 'black-translucent',
  },
  icons: {
    apple: '/icons/apple-touch-icon.png',
    icon: '/icons/icon-192.png',
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#0D0F0F',
}

export default function StudioLayout({ children }: { children: React.ReactNode }) {
  return (
    <div id="studio-root" style={{ minHeight: '100vh' }}>
      {/* Sets Light/Dark and the sidebar width before the first paint. */}
      <script dangerouslySetInnerHTML={{ __html: FRAME_BOOT_SCRIPT }} />
      <PwaRegister />
      <StayCurrent />
      <StudioFrame>{children}</StudioFrame>
    </div>
  )
}
