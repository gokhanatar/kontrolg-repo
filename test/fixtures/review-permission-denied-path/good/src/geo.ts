export function where(cb: (p: GeolocationPosition) => void, fail: () => void) {
  navigator.geolocation.getCurrentPosition(cb, fail, { timeout: 10000 });
}
