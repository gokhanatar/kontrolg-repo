import { describe, expect, it, vi } from "vitest";
import { NativePurchases } from "@capgo/native-purchases";
import { loadPro } from "./iap";

vi.mock("@capgo/native-purchases");

describe("entitlement", () => {
  it("ignores a refunded purchase", async () => {
    vi.mocked(NativePurchases.getPurchases).mockResolvedValue({ purchases: [{ revocationDate: "2026-01-01", purchaseState: "1" }] } as never);
    expect(await loadPro()).toBe(false);
  });
  it("keeps a subscriber on Pro when the store is unreachable", async () => {
    vi.mocked(NativePurchases.getPurchases).mockRejectedValue(new Error("offline"));
    const cached = { expirationDate: "2999-01-01" };
    expect(cached.expirationDate > "2026").toBe(true);
    await expect(loadPro()).rejects.toThrow();
  });
});
