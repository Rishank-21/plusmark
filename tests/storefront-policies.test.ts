import { describe, expect, it } from "vitest";
import {
  DEFAULT_POLICIES,
  POLICY_CONTACT_EMAIL,
  buildDefaultPoliciesMap,
  formatPolicyUpdatedAt,
  fullTextToSections,
  normalizeStorefrontPolicies,
  sectionsToFullText
} from "@/lib/storefront-policies";

describe("storefront policies", () => {
  it("uses plusmarkretail@gmail.com and omits hard-coded shipping/cancel fee amounts", () => {
    const combined = JSON.stringify(DEFAULT_POLICIES);
    expect(POLICY_CONTACT_EMAIL).toBe("plusmarkretail@gmail.com");
    expect(combined).toContain("plusmarkretail@gmail.com");
    expect(combined).not.toContain("palhariom698@gmail.com");
    expect(combined).not.toContain("₹999");
    expect(combined).not.toContain("₹60");
    expect(combined).not.toContain("₹50");
    expect(combined).not.toContain("₹40");
    expect(combined.toLowerCase()).not.toContain("exclude gst");
  });

  it("enforces 7-day replacement only, free shipping timeline, and GST-inclusive terms", () => {
    const map = buildDefaultPoliciesMap();
    const returnsText = JSON.stringify(map.returns).toLowerCase();
    expect(returnsText).toContain("7-day replacement");
    expect(returnsText).toContain("no returns");
    expect(returnsText).toContain("cancellation charges may apply");
    expect(returnsText).toContain("5–7 working days");

    const shippingText = JSON.stringify(map.shipping).toLowerCase();
    expect(shippingText).toContain("free");
    expect(shippingText).toContain("working days");

    const termsText = JSON.stringify(map.terms).toLowerCase();
    expect(termsText).toContain("inclusive of applicable gst");

    const privacyText = JSON.stringify(map.privacy);
    for (const provider of ["Razorpay", "Shiprocket", "Supabase", "Resend", "Cloudflare"]) {
      expect(privacyText).toContain(provider);
    }
    expect(privacyText).toContain("localStorage");
  });

  it("round-trips sections through full text and allows complete replacement", () => {
    const map = buildDefaultPoliciesMap();
    const raw = sectionsToFullText(map.privacy.sections);
    const parsed = fullTextToSections(raw);
    expect(parsed.length).toBe(map.privacy.sections.length);
    expect(parsed[0].title).toBe(map.privacy.sections[0].title);

    const custom = fullTextToSections("## Custom Rule\nNew policy line.\n\n- Point A\n- Point B");
    expect(custom).toEqual([
      { title: "Custom Rule", paragraphs: ["New policy line."], bullets: ["Point A", "Point B"] }
    ]);
  });

  it("normalizes partial overrides and formats updatedAt in IST", () => {
    const now = "2026-12-25T04:45:00.000Z";
    const normalized = normalizeStorefrontPolicies({
      privacy: {
        title: "Updated Privacy",
        summary: "Short summary",
        confirmed: ["Line 1"],
        sections: [{ title: "Data", paragraphs: ["Custom body"] }],
        updatedAt: now
      }
    });
    expect(normalized.privacy.title).toBe("Updated Privacy");
    expect(normalized.privacy.sections).toEqual([{ title: "Data", paragraphs: ["Custom body"] }]);
    expect(normalized.terms.title).toBe(buildDefaultPoliciesMap().terms.title);
    expect(formatPolicyUpdatedAt(now)).toContain("25 Dec 2026");
    expect(formatPolicyUpdatedAt(now)).toContain("IST");
  });
});
