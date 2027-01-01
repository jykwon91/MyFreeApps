import { describe, expect, it } from "vitest";
import { isDisposableEmailRefusal } from "../utils/isDisposableEmailRefusal";

const refusal = (item: object) => ({ status: 422, data: { detail: [item] } });

describe("isDisposableEmailRefusal", () => {
  it("is true for a disposable_email item on the email field", () => {
    expect(isDisposableEmailRefusal(refusal({ loc: ["body", "email"], type: "disposable_email" }))).toBe(true);
  });

  it.each([
    ["a plain invalid email", refusal({ loc: ["body", "email"], type: "value_error" })],
    ["email inside another field's path", refusal({ loc: ["body", "email", "x"], type: "disposable_email" })],
    ["another field", refusal({ loc: ["body", "org_role"], type: "disposable_email" })],
    ["a string detail", { status: 400, data: { detail: "disposable_email" } }],
    ["no body", { status: 500 }],
    ["nothing", undefined],
    ["null", null],
  ])("is false for %s", (_name, error) => {
    expect(isDisposableEmailRefusal(error)).toBe(false);
  });
});
