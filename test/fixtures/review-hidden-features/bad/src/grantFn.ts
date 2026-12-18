import { requireRole } from "./auth";

export async function setPlan(uid: string, role: string) {
  requireRole(role, "admin");
  return { uid, isPremium: true };
}
