import type { Metadata } from 'next'

// What iMessage / Facebook / WhatsApp show when the link is texted.
export const reviewMetadata: Metadata = {
  title: 'Thank you for celebrating with Blue Luna ✨',
  description: 'Tap to share your experience with Monica on Google.',
  robots: { index: false, follow: false },
  openGraph: {
    title: 'Thank you for celebrating with Blue Luna ✨',
    description: 'Tap to share your experience with Monica on Google.',
    url: 'https://bluelunaevents.com/review',
    siteName: 'Blue Luna Events',
    images: [{ url: 'https://bluelunaevents.com/images/review-card.jpg', width: 1200, height: 630, alt: 'Blue Luna Events — Thank you for celebrating with us' }],
    type: 'website',
  },
  twitter: { card: 'summary_large_image', images: ['https://bluelunaevents.com/images/review-card.jpg'] },
}
