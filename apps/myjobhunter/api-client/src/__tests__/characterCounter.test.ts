import { describe, expect, it } from "vitest";
import { COMPANY_NAME_MAX_LENGTH } from "../constants/companyFieldLimits";
import { COMPANY_FORM_PROBLEMS } from "../constants/companyFormProblems";
import { companyNameProblem } from "../utils/companyNameProblem";
import { countersFor } from "../utils/countersFor";
import { personFormCounters } from "../utils/personFormCounters";
import { personSentValues } from "../utils/personSentValues";
import { EMPTY_PERSON_FORM_VALUES } from "../constants/emptyPersonFormValues";
import { isPlainEmailAddress } from "../utils/isPlainEmailAddress";

const EMOJI = "😀";

describe("countersFor", () => {
  it("counts the trimmed fields that are near their limit and skips the rest", () => {
    const values = { name: ` ${"a".repeat(95)} `, notes: "short" };
    expect(countersFor(values, { name: 100, notes: 5000 })).toEqual({ name: "95 / 100" });
  });

  it("counts every field from the first character when asked to always show, still on the trimmed text", () => {
    const values = { name: ` ${"a".repeat(95)} `, notes: "short" };
    expect(countersFor(values, { name: 100, notes: 5000 }, "always")).toEqual({ name: "95 / 100", notes: "5 / 5,000" });
  });
});

describe("personFormCounters", () => {
  it("keeps the website's counters, shown only near the limit, unless the phone asks for all", () => {
    const values = { ...EMPTY_PERSON_FORM_VALUES, name: "Sam", notes: "x".repeat(4600) };
    expect(personFormCounters(values)).toEqual({ notes: "4,600 / 5,000" });
    expect(Object.keys(personFormCounters(values, "always")).sort()).toEqual(["email", "linkedin_url", "name", "notes", "title"]);
  });

  it("counts the link and address as they are sent: with https:// added, without the Name <...> wrapper", () => {
    const link = `linkedin.com/in/${"a".repeat(2045 - 16)}`;
    const wrapped = `Sam Lee <${"b".repeat(250)}>`;
    const values = { ...EMPTY_PERSON_FORM_VALUES, linkedin_url: link, email: wrapped };
    expect(personFormCounters(personSentValues(values), "always")).toMatchObject({ linkedin_url: "2,053 / 2,048", email: "250 / 254" });
    expect(personFormCounters(values, "always")).toMatchObject({ linkedin_url: "2,045 / 2,048", email: `${wrapped.length} / 254` });
  });
});

describe("companyNameProblem", () => {
  it("flags a name over the limit, counting an emoji once", () => {
    expect(companyNameProblem("x".repeat(COMPANY_NAME_MAX_LENGTH + 1))).toBe(COMPANY_FORM_PROBLEMS.nameTooLong);
    expect(companyNameProblem(EMOJI.repeat(COMPANY_NAME_MAX_LENGTH))).toBeUndefined();
  });

  it("doesn't call a blank or ordinary name too long", () => {
    expect(companyNameProblem("")).toBeUndefined();
    expect(companyNameProblem("Acme")).toBeUndefined();
  });
});

describe("isPlainEmailAddress", () => {
  it("measures the address in code points", () => {
    expect(isPlainEmailAddress("a@b.co")).toBe(true);
    expect(isPlainEmailAddress(`${EMOJI.repeat(64)}@b.co`)).toBe(true);
    expect(isPlainEmailAddress(`${EMOJI.repeat(65)}@b.co`)).toBe(false);
  });
});
