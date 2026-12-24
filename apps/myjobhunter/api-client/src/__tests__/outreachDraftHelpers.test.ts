import { describe, expect, it } from "vitest";
import type { CurrentUser } from "@platform/core/types/user/current-user";
import { CONNECTION_NOTE_MAX_LENGTH, FOLLOW_UP_TARGET_LENGTH } from "../constants/outreachDraftLimits";
import { isAiEnabled } from "../utils/isAiEnabled";
import { isOutreachDraftTooLong } from "../utils/isOutreachDraftTooLong";
import { outreachDraftLimit } from "../utils/outreachDraftLimit";
import { outreachDraftPatch } from "../utils/outreachDraftPatch";
import { outreachDraftTexts } from "../utils/outreachDraftTexts";

describe("outreachDraftLimit", () => {
  it("is the cap for a note and the aim for a follow-up", () => {
    expect(outreachDraftLimit("connection_note")).toBe(CONNECTION_NOTE_MAX_LENGTH);
    expect(outreachDraftLimit("follow_up")).toBe(FOLLOW_UP_TARGET_LENGTH);
  });
});

describe("isOutreachDraftTooLong", () => {
  it("counts a note in characters, not UTF-16 units", () => {
    expect(isOutreachDraftTooLong("connection_note", "a".repeat(CONNECTION_NOTE_MAX_LENGTH))).toBe(false);
    expect(isOutreachDraftTooLong("connection_note", "a".repeat(CONNECTION_NOTE_MAX_LENGTH + 1))).toBe(true);
    expect(isOutreachDraftTooLong("connection_note", "😀".repeat(CONNECTION_NOTE_MAX_LENGTH))).toBe(false);
  });

  it("never calls a follow-up too long, however long", () => {
    expect(isOutreachDraftTooLong("follow_up", "a".repeat(FOLLOW_UP_TARGET_LENGTH * 3))).toBe(false);
  });
});

describe("outreachDraftPatch", () => {
  it("saves each kind in its own field", () => {
    expect(outreachDraftPatch("connection_note", "Hi")).toEqual({ connection_note: "Hi" });
    expect(outreachDraftPatch("follow_up", "Hello")).toEqual({ follow_up_message: "Hello" });
  });
});

describe("outreachDraftTexts", () => {
  it("reads both messages, empty where there is none", () => {
    expect(outreachDraftTexts({ connection_note: null, follow_up_message: "Later" })).toEqual({ connection_note: "", follow_up: "Later" });
  });
});

describe("isAiEnabled", () => {
  const user = (extra: object) => ({ id: "u1", email: "a@example.com", ...extra }) as CurrentUser;

  it("is false only when the server says so", () => {
    expect(isAiEnabled(user({ ai_enabled: false }))).toBe(false);
    expect(isAiEnabled(user({ ai_enabled: true }))).toBe(true);
    expect(isAiEnabled(user({}))).toBe(true);
    expect(isAiEnabled(undefined)).toBe(true);
  });
});
