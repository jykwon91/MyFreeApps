import { describe, expect, it } from "vitest";
import { transcriptRetentionNotice } from "../utils/transcriptRetentionNotice";

describe("transcriptRetentionNotice", () => {
  it("says the window the backend reports", () => {
    expect(transcriptRetentionNotice(90)).toBe("Practice transcripts are deleted after 90 days of inactivity.");
  });

  it("says one day in the singular", () => {
    expect(transcriptRetentionNotice(1)).toBe("Practice transcripts are deleted after 1 day of inactivity.");
  });
});
