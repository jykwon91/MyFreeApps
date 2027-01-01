import { ENTRY_TEXT_MAX_LENGTH } from "@myquicklist/api-client/constants/entryLimits";
import { SHARED_INBOX_ERROR } from "../src/constants/sharedInbox";
import { parseSharedCapture } from "../src/features/outbox/parseSharedCapture";

const CLIENT_ID = "3f2b8c1e-5a4d-4e6f-9b7a-1c2d3e4f5a6b";
const OWNER = "owner-1";

function v1(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({ v: 1, client_id: CLIENT_ID, captured_at: "2026-12-30T10:15:30.000Z", ownerId: OWNER, text: "milk", ...overrides });
}

describe("parseSharedCapture, version 1", () => {
  it("reads a good file", () => {
    expect(parseSharedCapture(v1())).toEqual({
      kind: "ok",
      capture: { v: 1, client_id: CLIENT_ID, captured_at: "2026-12-30T10:15:30.000Z", ownerId: OWNER, text: "milk" },
    });
  });

  it("lowercases the client id and writes the date the way the app does", () => {
    const parsed = parseSharedCapture(v1({ client_id: CLIENT_ID.toUpperCase(), captured_at: "2026-12-30T05:15:30-05:00" }));
    expect(parsed).toMatchObject({ kind: "ok", capture: { client_id: CLIENT_ID, captured_at: "2026-12-30T10:15:30.000Z" } });
  });

  it("keeps newline, carriage return and tab, and strips the other C0 controls, NUL included", () => {
    const parsed = parseSharedCapture(v1({ text: "a\u0000b\nc\rd\te\u0007f\u001Fg\u000Bh\u000Ci" }));
    expect(parsed).toMatchObject({ kind: "ok", capture: { text: "ab\nc\rd\tefghi" } });
  });

  it("strips DEL and the C1 controls, NEL included, as the server refuses them", () => {
    const parsed = parseSharedCapture(v1({ text: "a\u007Fb\u0085c\u0080d\u009Fe\u00A0f" }));
    // U+00A0, a no-break space, is not a control.
    expect(parsed).toMatchObject({ kind: "ok", capture: { text: "abcde\u00A0f" } });
  });

  it("measures the length of the text the server will see, after stripping", () => {
    const padded = "x".repeat(ENTRY_TEXT_MAX_LENGTH) + "\u0000".repeat(50);
    expect(parseSharedCapture(v1({ text: padded })).kind).toBe("ok");
  });

  it("accepts text of exactly the limit and refuses one unit more, counting UTF-16 units", () => {
    expect(parseSharedCapture(v1({ text: "x".repeat(ENTRY_TEXT_MAX_LENGTH) })).kind).toBe("ok");
    expect(parseSharedCapture(v1({ text: "x".repeat(ENTRY_TEXT_MAX_LENGTH + 1) }))).toEqual({ kind: "invalid", code: SHARED_INBOX_ERROR.TOO_LONG });
    // Two emoji are four UTF-16 units.
    expect(parseSharedCapture(v1({ text: "\u{1F600}".repeat(ENTRY_TEXT_MAX_LENGTH / 2 + 1) }))).toEqual({ kind: "invalid", code: SHARED_INBOX_ERROR.TOO_LONG });
  });

  it("refuses text that is empty once trimmed or once its controls are stripped", () => {
    for (const text of ["", "   \n\t ", "\u0000\u0001"]) {
      expect(parseSharedCapture(v1({ text }))).toEqual({ kind: "invalid", code: SHARED_INBOX_ERROR.EMPTY });
    }
  });

  it.each([
    ["a client_id that isn't a UUID", { client_id: "not-a-uuid" }, SHARED_INBOX_ERROR.BAD_CLIENT_ID],
    ["a client_id of the wrong type", { client_id: 7 }, SHARED_INBOX_ERROR.BAD_CLIENT_ID],
    ["a missing client_id", { client_id: undefined }, SHARED_INBOX_ERROR.BAD_CLIENT_ID],
    ["a date that isn't ISO", { captured_at: "yesterday" }, SHARED_INBOX_ERROR.BAD_CAPTURED_AT],
    ["a date with no zone", { captured_at: "2026-12-30T10:15:30" }, SHARED_INBOX_ERROR.BAD_CAPTURED_AT],
    ["a date that doesn't exist", { captured_at: "2026-13-45T10:15:30Z" }, SHARED_INBOX_ERROR.BAD_CAPTURED_AT],
    ["an empty ownerId", { ownerId: "" }, SHARED_INBOX_ERROR.BAD_OWNER_ID],
    ["a missing ownerId", { ownerId: undefined }, SHARED_INBOX_ERROR.BAD_OWNER_ID],
    ["text that isn't a string", { text: ["milk"] }, SHARED_INBOX_ERROR.BAD_TEXT],
  ])("refuses %s", (_name, overrides, code) => {
    expect(parseSharedCapture(v1(overrides))).toEqual({ kind: "invalid", code });
  });
});

describe("parseSharedCapture, any file", () => {
  it.each([
    ["a version this app doesn't know", { v: 2 }],
    ["version 0", { v: 0 }],
    ["a far-future version", { v: 99 }],
  ])("leaves %s for a newer app", (_name, overrides) => {
    expect(parseSharedCapture(v1(overrides))).toEqual({ kind: "unknown_version" });
  });

  it("never lets an unknown version's text out", () => {
    expect(JSON.stringify(parseSharedCapture(v1({ v: 2, text: "secret words" })))).not.toContain("secret");
  });

  it.each([
    ["a version that isn't an integer", { v: "1" }],
    ["a fractional version", { v: 1.5 }],
    ["no version", { v: undefined }],
  ])("refuses %s", (_name, overrides) => {
    expect(parseSharedCapture(v1(overrides))).toEqual({ kind: "invalid", code: SHARED_INBOX_ERROR.BAD_VERSION });
  });

  it("refuses what isn't a JSON object, without echoing it", () => {
    expect(parseSharedCapture("{not json secret")).toEqual({ kind: "invalid", code: SHARED_INBOX_ERROR.UNREADABLE_JSON });
    expect(parseSharedCapture("")).toEqual({ kind: "invalid", code: SHARED_INBOX_ERROR.UNREADABLE_JSON });
    expect(parseSharedCapture("[1]")).toEqual({ kind: "invalid", code: SHARED_INBOX_ERROR.NOT_AN_OBJECT });
    expect(parseSharedCapture("null")).toEqual({ kind: "invalid", code: SHARED_INBOX_ERROR.NOT_AN_OBJECT });
    expect(parseSharedCapture('"text"')).toEqual({ kind: "invalid", code: SHARED_INBOX_ERROR.NOT_AN_OBJECT });
  });

  it("doesn't take a version from the object's prototype", () => {
    expect(parseSharedCapture('{"v":"constructor"}')).toEqual({ kind: "invalid", code: SHARED_INBOX_ERROR.BAD_VERSION });
  });
});
