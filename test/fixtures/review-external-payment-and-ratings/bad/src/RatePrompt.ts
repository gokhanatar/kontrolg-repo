import { InAppReview } from "in-app-review";

export async function afterRating(rating: number) {
  if (rating >= 4) {
    await InAppReview.requestReview();
  }
}
