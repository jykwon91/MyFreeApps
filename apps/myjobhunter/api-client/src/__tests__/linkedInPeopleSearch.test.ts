import { describe, expect, it } from "vitest";
import { linkedInPeopleSearchPresets } from "../utils/linkedInPeopleSearchPresets";
import { linkedInPeopleSearchUrl } from "../utils/linkedInPeopleSearchUrl";

describe("linkedInPeopleSearchUrl", () => {
  it("encodes the words into the people search and nothing else", () => {
    expect(linkedInPeopleSearchUrl(' "A&B Co" C# #1 ')).toBe(
      "https://www.linkedin.com/search/results/people/?keywords=%22A%26B%20Co%22%20C%23%20%231",
    );
  });

  it("has no link without words", () => {
    expect(linkedInPeopleSearchUrl("   ")).toBeNull();
  });
});

describe("linkedInPeopleSearchPresets", () => {
  it("offers recruiters, the role, managers, each school once, and the company", () => {
    const presets = linkedInPeopleSearchPresets("Acme", "Staff Engineer", ["State University", " state university ", "", "Tech Institute"]);
    expect(presets.map((preset) => preset.keywords)).toEqual([
      '"Acme" recruiter',
      '"Acme" "Staff Engineer"',
      '"Acme" engineering manager',
      '"Acme" "State University"',
      '"Acme" "Tech Institute"',
      '"Acme"',
    ]);
    expect(new Set(presets.map((preset) => preset.id)).size).toBe(presets.length);
  });

  it("leaves out the role search when no role is known", () => {
    for (const role of [undefined, "  "]) {
      expect(linkedInPeopleSearchPresets("Acme", role, []).map((preset) => preset.id)).toEqual(["recruiter", "manager", "company"]);
    }
  });

  it("keeps a name with quotes in one phrase", () => {
    expect(linkedInPeopleSearchPresets('The "Best" Co', undefined, [])[0].keywords).toBe('"The Best Co" recruiter');
  });
});
