import { describe, expect, it } from "vitest";
import { LINKEDIN_CONNECTION_MESSAGES as MESSAGES } from "../constants/linkedInConnectionMessages";
import { LINKEDIN_UPLOAD_MAX_BYTES } from "../constants/linkedInUploadLimits";
import { linkedInFileProblem } from "../utils/linkedInFileProblem";

describe("linkedInFileProblem", () => {
  it.each(["Connections.csv", "Basic_LinkedInDataExport.ZIP"])("accepts %s", (name) => {
    expect(linkedInFileProblem({ name, size: LINKEDIN_UPLOAD_MAX_BYTES })).toBeNull();
  });

  it("refuses other types and files over the limit", () => {
    expect(linkedInFileProblem({ name: "contacts.xlsx", size: 1 })).toBe(MESSAGES.wrongType);
    expect(linkedInFileProblem({ name: "Connections.csv", size: LINKEDIN_UPLOAD_MAX_BYTES + 1 })).toBe(MESSAGES.tooLarge);
  });

  it("says how many lines were skipped only when some were", () => {
    expect(MESSAGES.imported(1, 0)).toBe("Imported 1 connection.");
    expect(MESSAGES.imported(2, 3)).toBe("Imported 2 connections. Skipped 3 broken or repeated lines.");
  });

  it("words a skipped count on its own, as imported() does after the imported count", () => {
    expect(MESSAGES.skipped(1)).toBe("Skipped 1 broken or repeated line.");
    expect(MESSAGES.skipped(3)).toBe("Skipped 3 broken or repeated lines.");
    expect(MESSAGES.imported(5, 1)).toBe(`Imported 5 connections. ${MESSAGES.skipped(1)}`);
  });
});
