import { describe, expect, it } from "vitest";
import { reclassifyResultMessage } from "@/lib/reclassifyResultMessage";

describe("reclassifyResultMessage", () => {
  it("says there was nothing to do", () => {
    expect(reclassifyResultMessage({ total: 0, reclassified: 0, failed: 0 })).toBe(
      "No pending lineups to reclassify for this source.",
    );
  });

  it("counts a complete run, singular and plural", () => {
    expect(reclassifyResultMessage({ total: 1, reclassified: 1, failed: 0 })).toBe(
      "Reclassified 1 of 1 pending lineup.",
    );
    expect(reclassifyResultMessage({ total: 4, reclassified: 4, failed: 0 })).toBe(
      "Reclassified 4 of 4 pending lineups.",
    );
  });

  it("names the ones still pending when the run was capped", () => {
    expect(reclassifyResultMessage({ total: 30, reclassified: 25, failed: 0 })).toBe(
      "Reclassified 25 of 30 pending lineups (5 still pending — run again).",
    );
  });

  it("counts failures, and the remainder after them", () => {
    expect(reclassifyResultMessage({ total: 5, reclassified: 3, failed: 2 })).toBe(
      "Reclassified 3 of 5 pending lineups, 2 failed.",
    );
    expect(reclassifyResultMessage({ total: 10, reclassified: 3, failed: 2 })).toBe(
      "Reclassified 3 of 10 pending lineups, 2 failed (5 still pending — run again).",
    );
  });
});
