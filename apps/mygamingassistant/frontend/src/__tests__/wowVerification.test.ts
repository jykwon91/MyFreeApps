import { describe, expect, it } from "vitest";
import { VENDOR_TEXT } from "@mygamingassistant/api-client/wow/data/vendors/vendorPageConfig";
import { summarizeVerification } from "@mygamingassistant/api-client/wow/lib/verification/summarizeVerification";

const manifest = { apiBuild: "1.60.1.70399", clientBuild: "1.60.1.71037", checked: 5, missing: [], differs: {} };

describe("summarizeVerification", () => {
  it("says every item matches only when none is missing or differs", () => {
    const summary = summarizeVerification(manifest);
    expect(summary.confirmed).toBe(5);
    expect(VENDOR_TEXT.apiCheck(summary)).toContain("all 5 items' prices and reputation requirements match");
  });

  it("counts missing and differing items as unconfirmed", () => {
    const summary = summarizeVerification({ ...manifest, missing: [1], differs: { "2": { price: [1, 2] } } });
    expect(summary.confirmed).toBe(3);
    expect(VENDOR_TEXT.apiCheck(summary)).toContain("3 of 5 items match");
  });
});
