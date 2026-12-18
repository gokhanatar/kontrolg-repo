import { InAppReview } from "in-app-review";

export async function afterSuccess() {
  await InAppReview.requestReview();
}
