export function where(cb: (p: GeolocationPosition) => void) {
  navigator.geolocation.getCurrentPosition(cb);
}
