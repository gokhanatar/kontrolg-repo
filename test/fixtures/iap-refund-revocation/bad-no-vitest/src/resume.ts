import { App } from "@capacitor/app";
import { loadPro } from "./iap";

App.addListener("appStateChange", ({ isActive }) => {
  if (isActive) void loadPro();
});
