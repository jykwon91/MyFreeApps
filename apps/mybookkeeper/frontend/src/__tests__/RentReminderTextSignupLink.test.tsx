import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import RentReminderTextSignupLink from "@/app/features/rent/RentReminderTextSignupLink";
import { textSignupLinkMessage } from "@mybookkeeper/api-client/utils/textSignupLinkMessage";

const URL = "https://mbk.example/sms-signup/tok123";
const createLink = vi.fn();
const linkState = { isLoading: false };

vi.mock("@mybookkeeper/api-client/store/rentRemindersApi", () => ({
  useCreateSmsSignupLinkMutation: () => [createLink, linkState],
}));

vi.mock("@platform/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@platform/ui")>()),
  showSuccess: vi.fn(),
  showError: vi.fn(),
}));

import { showError, showSuccess } from "@platform/ui";

const writeText = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  linkState.isLoading = false;
  createLink.mockReturnValue({ unwrap: () => Promise.resolve({ url: URL, expires_at: "2027-01-02T00:00:00Z" }) });
  writeText.mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
});
afterEach(cleanup);

describe("RentReminderTextSignupLink", () => {
  it.each([
    ["signed_up", "Signed up"],
    ["declined", "Declined"],
    ["not_yet", "Not yet"],
  ] as const)("shows %s as %s", (status, label) => {
    render(<RentReminderTextSignupLink applicantId="app-1" status={status} canWrite />);
    expect(screen.getByTestId("rent-reminder-text-signup-status")).toHaveTextContent(label);
  });

  it("makes the tenant a link and copies the ready-to-send message", async () => {
    render(<RentReminderTextSignupLink applicantId="app-1" status="not_yet" canWrite />);
    await userEvent.click(screen.getByRole("button", { name: "Copy sign-up link" }));

    await waitFor(() => expect(writeText).toHaveBeenCalledWith(textSignupLinkMessage(URL)));
    expect(createLink).toHaveBeenCalledWith("app-1");
    expect(showSuccess).toHaveBeenCalledWith(
      "Sign-up message copied. Paste it into a text or email to your tenant.",
    );
  });

  it("shows the button as busy while the link is being made", () => {
    linkState.isLoading = true;
    render(<RentReminderTextSignupLink applicantId="app-1" status="not_yet" canWrite />);
    const button = screen.getByTestId("rent-reminder-copy-signup-link");
    expect(button).toBeDisabled();
    expect(button).toHaveTextContent("Copying...");
  });

  it("says so when the link couldn't be made, and copies nothing", async () => {
    createLink.mockReturnValue({ unwrap: () => Promise.reject({ status: 500, data: {} }) });
    render(<RentReminderTextSignupLink applicantId="app-1" status="not_yet" canWrite />);
    await userEvent.click(screen.getByRole("button", { name: "Copy sign-up link" }));

    await waitFor(() => expect(showError).toHaveBeenCalledWith("I couldn't make a sign-up link. Want to try again?"));
    expect(writeText).not.toHaveBeenCalled();
  });

  it("shows the message to copy by hand when the browser won't take it", async () => {
    writeText.mockRejectedValue(new Error("denied"));
    render(<RentReminderTextSignupLink applicantId="app-1" status="not_yet" canWrite />);
    await userEvent.click(screen.getByRole("button", { name: "Copy sign-up link" }));

    expect(await screen.findByTestId("rent-reminder-signup-message")).toHaveValue(textSignupLinkMessage(URL));
    expect(showError).toHaveBeenCalledWith("I couldn't copy it. Select the message below and copy it yourself.");
  });

  it("shows only the status to a read-only member", () => {
    render(<RentReminderTextSignupLink applicantId="app-1" status="declined" canWrite={false} />);
    expect(screen.getByTestId("rent-reminder-text-signup-status")).toHaveTextContent("Declined");
    expect(screen.queryByRole("button", { name: "Copy sign-up link" })).not.toBeInTheDocument();
  });
});
