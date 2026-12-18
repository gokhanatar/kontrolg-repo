// Suggests a category from the place the expense was entered.
export function nearbyPlace(cb: (p: GeolocationPosition) => void) {
  navigator.geolocation.getCurrentPosition(cb);
}
