if (import.meta.env.DEV) {
  const mode = new URLSearchParams(location.search).get("unlock");
  console.log(mode);
}

export function forced() {
  if (import.meta.env.DEV) {
    return import.meta.env.VITE_FORCE_PREMIUM === "1";
  }
  return false;
}
