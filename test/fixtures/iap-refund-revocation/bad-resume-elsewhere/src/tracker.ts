import { App } from "@capacitor/app";

export function restartTracking(): void {}

App.addListener("appStateChange", ({ isActive }) => {
  if (isActive) restartTracking();
});
