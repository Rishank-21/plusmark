import { describe, expect, it } from "vitest";
import { normalizeLogisticsSettings } from "../src/lib/logistics/types";
import { formatPincodeHint } from "../src/lib/pincode";

describe("Pincode Provider Priority & Manual Shipping Default", () => {
  it("defaults logistics fulfilment mode to manual shipping", () => {
    const def = normalizeLogisticsSettings(null);
    expect(def.defaultFulfilmentMode).toBe("manual");
  });

  it("formats primary provider vs India Post fallback hints accurately", () => {
    expect(
      formatPincodeHint({
        district: "Mumbai",
        state: "Maharashtra",
        postOffice: "Fort",
        source: "delhivery",
        providerName: "Delhivery One",
        serviceable: true,
        codAvailable: true
      })
    ).toContain("Verified via Delhivery One");

    expect(
      formatPincodeHint({
        district: "Mumbai",
        state: "Maharashtra",
        postOffice: "Fort",
        source: "delhivery",
        providerName: "Delhivery One",
        serviceable: true,
        codAvailable: false
      })
    ).toContain("Prepaid only");

    expect(
      formatPincodeHint({
        district: "Tawang",
        state: "Arunachal Pradesh",
        postOffice: null,
        source: "delhivery",
        providerName: "Delhivery One",
        serviceable: false,
        codAvailable: false
      })
    ).toContain("Currently unserviceable via Delhivery One");

    expect(
      formatPincodeHint({
        district: "Ahmedabad",
        state: "Gujarat",
        postOffice: "Narol",
        source: "india_post",
        providerName: "India Post",
        serviceable: true,
        codAvailable: null
      })
    ).toContain("India Post lookup (fallback)");
  });
});
