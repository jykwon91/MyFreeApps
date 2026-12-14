import { describe, expect, it } from "vitest";
import { EMPTY_PERSON_FORM_VALUES } from "../constants/emptyPersonFormValues";
import { PERSON_ROLE_OPTIONS } from "../constants/personRoleOptions";
import type { Person } from "../types/person/person";
import type { PersonFormValues } from "../types/person/person-form-values";
import { alreadySavedPersonId } from "../utils/alreadySavedPersonId";
import { formatPersonRole } from "../utils/formatPersonRole";
import { personCreateRequest } from "../utils/personCreateRequest";
import { personFieldMessage } from "../utils/personFieldMessage";
import { personFormErrors } from "../utils/personFormErrors";
import { personFormValues } from "../utils/personFormValues";
import { personServerErrors } from "../utils/personServerErrors";
import { personUpdateRequest } from "../utils/personUpdateRequest";
import { splitPeopleByApplication } from "../utils/splitPeopleByApplication";

const form = (overrides: Partial<PersonFormValues>): PersonFormValues => ({ ...EMPTY_PERSON_FORM_VALUES, ...overrides });

const person = (overrides: Partial<Person>): Person => ({
  id: "p-1",
  user_id: "u-1",
  company_id: "c-1",
  application_id: null,
  name: "Sam Lee",
  title: null,
  email: null,
  linkedin_url: null,
  role: null,
  notes: null,
  connection_note: null,
  follow_up_message: null,
  company_name: "Acme",
  status: "to_contact",
  status_changed_at: null,
  next_follow_up_on: null,
  follow_up_due: false,
  is_first_degree: false,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
  ...overrides,
});

describe("personFormErrors", () => {
  it("needs a name, an email or a profile, blank space not counting", () => {
    expect(personFormErrors(EMPTY_PERSON_FORM_VALUES)).toEqual({ name: "identity_required" });
    expect(personFormErrors(form({ name: "  ", title: "Engineer" }))).toEqual({ name: "identity_required" });
    expect(personFormErrors(form({ name: "Sam" }))).toEqual({});
    expect(personFormErrors(form({ email: "sam@stripe.com" }))).toEqual({});
    expect(personFormErrors(form({ linkedin_url: "linkedin.com/in/sam" }))).toEqual({});
  });

  it.each([
    "linkedin.com/in/sam-lee",
    "https://www.linkedin.com/in/sam-lee/",
    "http://uk.linkedin.com/in/sam-lee/en?trk=x#about",
    "https://www.linkedin.com/in/jos%C3%A9",
    "www.linkedin.com/in/José",
  ])("takes the profile link %s", (linkedin_url) => {
    expect(personFormErrors(form({ linkedin_url }))).toEqual({});
  });

  it.each([
    "https://www.linkedin.com/company/stripe",
    "https://linkedin.com.evil.example/in/sam",
    "https://example.com/in/sam",
    "https://www.linkedin.com/in/",
    "javascript:alert(1)",
  ])("refuses %s as a profile link", (linkedin_url) => {
    expect(personFormErrors(form({ name: "Sam", linkedin_url }))).toEqual({ linkedin_url: "invalid" });
  });

  it("refuses an email that isn't one plain address", () => {
    expect(personFormErrors(form({ email: "sam at stripe" }))).toEqual({ email: "invalid" });
  });

  it("leaves a link saved before today's rule alone until it is changed", () => {
    const saved = form({ name: "Sam", linkedin_url: "https://example.com/sam" });
    expect(personFormErrors({ ...saved, title: "Recruiter" }, saved)).toEqual({});
    expect(personFormErrors({ ...saved, linkedin_url: "https://example.com/other" }, saved)).toEqual({
      linkedin_url: "invalid",
    });
  });

  it("words its own problem first, else what the server said", () => {
    expect(personFieldMessage({ name: "too_long" }, {}, "name")).toBe("Keep this to 200 characters or fewer.");
    expect(personFieldMessage({}, { email: "Not real" }, "email")).toBe("Not real");
    expect(personFieldMessage({}, {}, "email")).toBeUndefined();
  });
});

describe("person requests", () => {
  it("creates with the company, the application when there is one, and only filled fields", () => {
    const values = form({ name: " Sam ", email: "Sam <sam@stripe.com>", linkedin_url: "linkedin.com/in/sam", role: "alumni" });
    expect(personCreateRequest(values, "c-1", "a-1")).toEqual({
      company_id: "c-1",
      application_id: "a-1",
      name: "Sam",
      email: "sam@stripe.com",
      linkedin_url: "https://linkedin.com/in/sam",
      role: "alumni",
    });
    expect(personCreateRequest(form({ name: "Sam" }), "c-1")).toEqual({ company_id: "c-1", name: "Sam" });
  });

  it("patches only what changed, clearing with null", () => {
    const saved = personFormValues(person({ title: "Engineer", linkedin_url: "https://example.com/sam" }));
    expect(personUpdateRequest(saved, saved)).toEqual({});
    expect(personUpdateRequest({ ...saved, title: "", notes: " Same school " }, saved)).toEqual({
      title: null,
      notes: "Same school",
    });
  });

  it("never clears a relationship this client doesn't know", () => {
    const saved = personFormValues(person({ role: "mentor" }));
    expect(saved.role).toBe("");
    expect(personUpdateRequest({ ...saved, name: "Sam L" }, saved)).toEqual({ name: "Sam L" });
    expect(formatPersonRole("mentor")).toBe("Mentor");
  });

  it("offers the new relationships", () => {
    expect(PERSON_ROLE_OPTIONS.map((option) => option.value)).toEqual([
      "recruiter",
      "hiring_manager",
      "interviewer",
      "referrer",
      "alumni",
      "engineer",
      "peer",
      "other",
    ]);
  });
});

describe("server answers", () => {
  it("puts a 422 under the field it names", () => {
    const error = { status: 422, data: { detail: [{ loc: ["body", "linkedin_url"], msg: "Value error, Not a profile" }] } };
    expect(personServerErrors(error)).toEqual({ linkedin_url: "Not a profile" });
  });

  it("finds who already has the profile in the coded 409 only", () => {
    const detail = { code: "PERSON_ALREADY_SAVED", message: "x", existing_id: "p-9" };
    expect(alreadySavedPersonId({ status: 409, data: { detail } })).toBe("p-9");
    expect(alreadySavedPersonId({ status: 409, data: { detail: "nope" } })).toBeNull();
    expect(alreadySavedPersonId({ status: 500, data: { detail } })).toBeNull();
  });
});

describe("splitPeopleByApplication", () => {
  it("separates this application's people from the rest of the company", () => {
    const mine = person({ id: "1", application_id: "a-1" });
    const theirs = person({ id: "2", application_id: "a-2" });
    const loose = person({ id: "3" });
    expect(splitPeopleByApplication([mine, theirs, loose], "a-1")).toEqual({
      forApplication: [mine],
      others: [theirs, loose],
    });
  });
});
