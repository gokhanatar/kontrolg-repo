export const forced = import.meta.env.VITE_FORCE_PREMIUM === "1";

export function reviewerBranch(isAppStoreReview: boolean) {
  return isAppStoreReview ? "reduced" : "full";
}

export function readMode(params: URLSearchParams) {
  return params.get("unlock") === "1";
}
