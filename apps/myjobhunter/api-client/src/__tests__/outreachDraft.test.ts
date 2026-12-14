import { describe, expect, it } from "vitest";
import { defaultOutreachDraftKind } from "../utils/defaultOutreachDraftKind";
import { outreachSentStatus } from "../utils/outreachSentStatus";

describe("outreachSentStatus", () => {
  it.each([
    ["connection_note", "to_contact", "requested"],
    ["connection_note", "requested", null],
    ["connection_note", "replied", null],
    ["connection_note", "closed", null],
    ["follow_up", "to_contact", "messaged"],
    ["follow_up", "connected", "messaged"],
    ["follow_up", "messaged", null],
    ["follow_up", "replied", null],
    ["follow_up", "closed", null],
  ] as const)("%s while %s offers %s", (kind, current, offered) => {
    expect(outreachSentStatus(kind, current)).toBe(offered);
  });
});

describe("defaultOutreachDraftKind", () => {
  it.each([
    ["to_contact", "connection_note"],
    ["requested", "connection_note"],
    ["connected", "follow_up"],
    ["replied", "follow_up"],
  ])("starts %s on %s", (status, kind) => {
    expect(defaultOutreachDraftKind(status)).toBe(kind);
  });
});
