import { describe, expect, it } from "vitest";
import type { RentReminderOverview } from "../types/rent/rent-reminder-overview";
import { needsTextSignup } from "../utils/needsTextSignup";
import { textSignupNote } from "../utils/textSignupNote";

type Shown = Pick<RentReminderOverview, "sms" | "tenant_has_phone" | "tenant_signed_up_for_texts">;

const NOT_SIGNED_UP: Shown = {
  sms: { available: true, allowed: true, from_number: null, signup_url: "https://mbk.example/sms-signup" },
  tenant_has_phone: true,
  tenant_signed_up_for_texts: false,
};

describe("needsTextSignup", () => {
  it("is true when a text could go but the tenant's number hasn't agreed to texts", () => {
    expect(needsTextSignup(NOT_SIGNED_UP)).toBe(true);
  });

  it("is false once the number has agreed", () => {
    expect(needsTextSignup({ ...NOT_SIGNED_UP, tenant_signed_up_for_texts: true })).toBe(false);
  });

  it("isn't said when a text couldn't go anyway", () => {
    expect(needsTextSignup({ ...NOT_SIGNED_UP, sms: { ...NOT_SIGNED_UP.sms, available: false } })).toBe(false);
    expect(needsTextSignup({ ...NOT_SIGNED_UP, sms: { ...NOT_SIGNED_UP.sms, allowed: false } })).toBe(false);
    expect(needsTextSignup({ ...NOT_SIGNED_UP, tenant_has_phone: false })).toBe(false);
  });
});

describe("textSignupNote", () => {
  it("says why no text will go out, then the page to sign up on", () => {
    expect(textSignupNote("https://mbk.example/sms-signup")).toBe(
      "This tenant's number hasn't agreed to texts, so no text will go out. Send them this page and ask them to sign up with the number on their record and tick the box: https://mbk.example/sms-signup",
    );
  });
});
