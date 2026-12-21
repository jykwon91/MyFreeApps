import { describe, expect, it } from "vitest";
import { RESUME_PARSING_REFUSALS } from "../constants/resumeParsingRefusals";
import { resumeParsingRefusal } from "../utils/resumeParsingRefusal";

describe("resumeParsingRefusal", () => {
  it("returns the stored reason for a job kept but not read on purpose", () => {
    for (const reason of RESUME_PARSING_REFUSALS) {
      expect(resumeParsingRefusal({ status: "failed", error_message: reason })).toBe(reason);
    }
  });

  it("is null for a queued job, and for a failure the server did not choose", () => {
    expect(resumeParsingRefusal({ status: "queued", error_message: null })).toBeNull();
    expect(resumeParsingRefusal({ status: "failed", error_message: "The PDF may be image-only." })).toBeNull();
    expect(resumeParsingRefusal({ status: "complete", error_message: RESUME_PARSING_REFUSALS[0] })).toBeNull();
  });
});
