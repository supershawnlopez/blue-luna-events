import ReviewRedirect from './ReviewRedirect'
import { reviewMetadata } from './reviewMetadata'

export const metadata = reviewMetadata

export default function ReviewPage() {
  return <ReviewRedirect />
}
