import { describe, expect, it } from "vitest";
import { PERSON_MESSAGES } from "../constants/personMessages";
import type { Person } from "../types/person/person";
import { personChangedCurrent } from "../utils/personChangedCurrent";
import { personChangedMessage } from "../utils/personChangedMessage";
import { personChangedRefusal } from "./support/personChangedRefusal";

const current = { id: "p-1", status: "requested", updated_at: "2026-12-26T10:00:00.123456Z" } as Person;

describe("a change refused because the person changed elsewhere", () => {
  it("gives the person as they are now, and what to say", () => {
    expect(personChangedCurrent(personChangedRefusal(current))).toBe(current);
    expect(personChangedMessage(personChangedRefusal(current))).toBe(PERSON_MESSAGES.changedElsewhere);
  });

  it.each([
    ["another conflict", { status: 409, data: { detail: { code: "PERSON_ALREADY_SAVED", message: "", existing_id: "p-2" } } }],
    ["a conflict with no current person", { status: 409, data: { detail: { code: "PERSON_CHANGED", message: "" } } }],
    ["the same code on another status", { status: 422, data: { detail: { code: "PERSON_CHANGED", current } } }],
    ["a plain string detail", { status: 409, data: { detail: "Conflict" } }],
    ["no answer", new Error("offline")],
  ])("is nothing for %s", (_name, error) => {
    expect(personChangedCurrent(error)).toBeNull();
    expect(personChangedMessage(error)).toBeNull();
  });
});
