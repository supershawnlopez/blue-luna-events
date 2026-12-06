import ReviewRedirect from '../ReviewRedirect'
import { reviewMetadata } from '../reviewMetadata'

export const metadata = reviewMetadata

// bluelunaevents.com/review/donna — same page, but Studio knows Donna opened it.
export default function PersonalReviewPage({ params }: { params: { slug: string } }) {
  return <ReviewRedirect slug={params.slug} />
}
