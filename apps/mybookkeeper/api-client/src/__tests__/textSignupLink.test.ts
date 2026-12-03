import { describe, expect, it } from "vitest";
import { SMS_SIGNUP_LINK_TTL_DAYS, TEXT_SIGNUP_STATUS_LABELS } from "../constants/textSignupLink";
import { applicantEventLabel } from "../utils/applicantEvents";
import { textSignupLinkMessage } from "../utils/textSignupLinkMessage";

const URL = "https://mbk.example/sms-signup/abc123";

describe("textSignupLinkMessage", () => {
  it("is ready to send: the link, that it's optional, and how long it works", () => {
    const message = textSignupLinkMessage(URL);

    expect(message.endsWith(URL)).toBe(true);
    expect(message).toContain("optional");
    expect(message).toContain(`${SMS_SIGNUP_LINK_TTL_DAYS} days`);
  });

  it("says nothing about the tenant", () => {
    expect(textSignupLinkMessage(URL)).not.toMatch(/\d{3}-\d{4}/);
  });
});

describe("text sign-up labels", () => {
  it("names every status", () => {
    expect(TEXT_SIGNUP_STATUS_LABELS).toEqual({ signed_up: "Signed up", declined: "Declined", not_yet: "Not yet" });
  });

  it("labels a phone change on the tenant's history", () => {
    expect(applicantEventLabel("contact_phone_changed")).toBe("Phone number updated");
  });
});
