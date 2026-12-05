import type { RentReminderSend } from "@mybookkeeper/api-client/types/rent/rent-reminder-send";
import { sendOutcome } from "../src/features/rent/rentReminderDisplay";
import { aReminderSend } from "../test-support/aRentReminder";

const EMAIL = aReminderSend();
const SECOND = aReminderSend({ id: "send2", address_slot: "alternate" });
const TEXT = aReminderSend({ id: "send3", channel: "sms", status: "sent_to_provider" });
const failed = (row: RentReminderSend, error_code = "email_send_failed"): RentReminderSend => ({ ...row, status: "failed", error_code });
const WITH_TWILIO = "The text is with Twilio, and I'll show in the history whether it went out.";

describe("what Send now says when the email goes to two addresses", () => {
  it("says both got it", () => {
    expect(sendOutcome([EMAIL, SECOND], "Dana")).toEqual({ message: "I sent the email to Dana at both addresses.", isProblem: false });
    expect(sendOutcome([EMAIL, SECOND, TEXT], null).message).toBe(`I sent the email to them at both addresses. ${WITH_TWILIO}`);
  });

  it("says which address missed out, and that it can't resend only that one", () => {
    expect(sendOutcome([EMAIL, failed(SECOND)], "Dana")).toEqual({
      message: "The email went out. The alternate email didn't go out. The mail server didn't take it. I can't resend just what didn't go out.",
      isProblem: true,
    });
  });

  it("offers another try only when nothing went out", () => {
    expect(sendOutcome([failed(EMAIL), failed(SECOND)], "Dana").message).toBe(
      "The email didn't go out. The mail server didn't take it. The alternate email didn't go out. The mail server didn't take it. You can try again once that's fixed.",
    );
  });

  it("names the address in doubt and never says to try again", () => {
    const { message } = sendOutcome([EMAIL, failed(SECOND, "email_outcome_unknown")], "Dana");
    expect(message).toContain("I can't tell if the alternate email went out.");
    expect(message).not.toContain("try again");
  });

  it("calls a lone alternate send the alternate email when it fails", () => {
    expect(sendOutcome([failed(SECOND)], "Dana").message).toContain("The alternate email didn't go out.");
  });
});
