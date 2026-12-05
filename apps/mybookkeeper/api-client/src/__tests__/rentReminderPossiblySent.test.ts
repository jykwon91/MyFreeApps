import { describe, expect, it } from "vitest";
import type { RentReminderTarget } from "../types/rent/rent-reminder-target";
import { rentReminderSendLabel, rentReminderSendWords } from "../utils/rentReminderChannelWords";
import { possiblySentAdvice, possiblySentWarning } from "../utils/rentReminderPossiblySent";

const EMAIL: RentReminderTarget = { channel: "email", address_slot: "primary" };
const ALTERNATE: RentReminderTarget = { channel: "email", address_slot: "alternate" };
const TEXT: RentReminderTarget = { channel: "sms", address_slot: "primary" };

describe("a send's name", () => {
  it("tells the email to each address apart", () => {
    expect([EMAIL, ALTERNATE, TEXT].map(rentReminderSendLabel)).toEqual(["Email", "Alternate email", "Text"]);
    expect(rentReminderSendWords([EMAIL, ALTERNATE, TEXT])).toBe("email, alternate email and text");
  });
});

describe("possiblySentAdvice", () => {
  it("points a text to Twilio's messaging logs, or the tenant", () => {
    expect(possiblySentAdvice([TEXT], "Dana")).toBe(
      "Check the Twilio console's messaging logs (or ask Dana) before sending it again.",
    );
  });

  it("never sends an email to Twilio: an email is checked with the tenant", () => {
    const advice = possiblySentAdvice([EMAIL], "Dana");
    expect(advice).toBe("Ask Dana whether the email arrived before sending it again.");
    expect(advice).not.toContain("Twilio");
  });

  it("says which address when only the alternate's email is in doubt", () => {
    expect(possiblySentAdvice([ALTERNATE], "Dana")).toBe(
      "Ask Dana whether the alternate email arrived before sending it again.",
    );
  });

  it("asks about both emails together", () => {
    expect(possiblySentAdvice([EMAIL, ALTERNATE], "Dana")).toBe(
      "Ask Dana whether the emails arrived before sending them again.",
    );
  });

  it("says where to check each one when both may have gone out, whatever their order", () => {
    const both =
      "Check the Twilio console's messaging logs for the text, and ask Dana about the email, before sending them again.";
    expect(possiblySentAdvice([EMAIL, TEXT], "Dana")).toBe(both);
    expect(possiblySentAdvice([TEXT, EMAIL], "Dana")).toBe(both);
  });
});

describe("possiblySentWarning", () => {
  it("names the tries that may have gone out, then says where to check", () => {
    expect(possiblySentWarning([EMAIL, TEXT], "the tenant")).toBe(
      "The last email and text may already have reached the tenant. " +
        "Check the Twilio console's messaging logs for the text, and ask the tenant about the email, before sending them again.",
    );
  });

  it("names the tenant the way the app does", () => {
    expect(possiblySentWarning([EMAIL], "Dana")).toBe(
      "The last email may already have reached Dana. Ask Dana whether the email arrived before sending it again.",
    );
    expect(possiblySentWarning([TEXT], "them")).toBe(
      "The last text may already have reached them. Check the Twilio console's messaging logs (or ask them) before sending it again.",
    );
  });
});
