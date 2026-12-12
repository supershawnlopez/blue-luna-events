import type { Metadata } from 'next'
import GrabAndGoShop from '@/components/grab-and-go/GrabAndGoShop'

export const metadata: Metadata = {
  title: 'Grab & Go Balloon Garlands, Arches & Columns in Tucson | Blue Luna Events',
  description: 'Ready-made balloon garlands, arches and columns in your colors. Pick up in Tucson or we deliver, by appointment. See your price as you build it.',
  openGraph: {
    title: 'Grab & Go Balloon Décor in Tucson | Blue Luna Events',
    description: 'Ready-made balloon garlands, arches and columns in your colors. Pick it up or we deliver.',
    url: 'https://bluelunaevents.com/grab-and-go',
  },
  alternates: { canonical: 'https://bluelunaevents.com/grab-and-go' },
}

export default function GrabAndGoPage() {
  return <GrabAndGoShop />
}
