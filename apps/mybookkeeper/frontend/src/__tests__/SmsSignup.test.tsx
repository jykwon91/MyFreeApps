import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import SmsSignup from "@/app/pages/SmsSignup";
import {
  SMS_CONSENT_CHECKBOX_LABEL,
  SMS_CONSENT_DISCLOSURE,
  SMS_CONSENT_VERSION,
} from "@mybookkeeper/api-client/constants/smsConsent";
import { SMS_SIGNUP_MESSAGES } from "@/app/features/sms-signup/sms-signup-messages";

const submitSignup = vi.fn();
let isLoading = false;
vi.mock("@mybookkeeper/api-client/store/smsConsentsApi", () => ({
  useSubmitSmsSignupMutation: () => [submitSignup, { isLoading }],
}));

function renderPage() {
  return render(
    <MemoryRouter>
      <SmsSignup />
    </MemoryRouter>,
  );
}

async function fillIn(name = "Ravi Shah", phone = "(713) 555-0100") {
  await userEvent.type(screen.getByLabelText("Your name"), name);
  await userEvent.type(screen.getByLabelText("Mobile number"), phone);
}

beforeEach(() => {
  submitSignup.mockReset();
  isLoading = false;
});
afterEach(cleanup);

describe("SmsSignup", () => {
  it("shows its own unchecked box with the exact label", () => {
    renderPage();
    const box = screen.getByRole("checkbox", { name: SMS_CONSENT_CHECKBOX_LABEL });
    expect(box).not.toBeChecked();
    expect(screen.getAllByRole("checkbox")).toHaveLength(1);
  });

  it("shows every sentence of the disclosure next to the box, with the policy links", () => {
    renderPage();
    for (const sentence of SMS_CONSENT_DISCLOSURE) {
      expect(screen.getByText(sentence)).toBeInTheDocument();
    }
    const box = screen.getByRole("checkbox");
    const disclosure = screen.getByTestId("sms-consent-disclosure");
    expect(box).toHaveAttribute("aria-describedby", disclosure.id);
    expect(within(disclosure).getByRole("link", { name: "Privacy Policy" })).toHaveAttribute("href", "/privacy");
    expect(within(disclosure).getByRole("link", { name: "Terms of Service" })).toHaveAttribute(
      "href",
      "/terms#text-messages",
    );
  });

  it("names what's missing and sends nothing", async () => {
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Send" }));

    expect(screen.getByText(SMS_SIGNUP_MESSAGES.nameRequired)).toBeInTheDocument();
    expect(screen.getByText(SMS_SIGNUP_MESSAGES.phoneRequired)).toBeInTheDocument();
    expect(submitSignup).not.toHaveBeenCalled();
  });

  it("refuses a number that isn't a US mobile", async () => {
    renderPage();
    await fillIn("Ravi Shah", "555-0100");
    await userEvent.click(screen.getByRole("button", { name: "Send" }));

    expect(screen.getByText(SMS_SIGNUP_MESSAGES.phoneInvalid)).toBeInTheDocument();
    expect(submitSignup).not.toHaveBeenCalled();
  });

  it("sends without the box ticked, as a no, and says it doesn't affect renting", async () => {
    submitSignup.mockReturnValue({ unwrap: () => Promise.resolve({ status: "received" }) });
    renderPage();
    await fillIn();
    await userEvent.click(screen.getByRole("button", { name: "Send" }));

    await waitFor(() => expect(screen.getByTestId("sms-signup-success")).toBeInTheDocument());
    expect(submitSignup).toHaveBeenCalledWith({
      body: {
        full_name: "Ravi Shah",
        mobile_phone: "(713) 555-0100",
        consent: false,
        consent_version: SMS_CONSENT_VERSION,
      },
      turnstileToken: "",
    });
    expect(screen.getByText(/doesn't affect renting/)).toBeInTheDocument();
  });

  it("sends a yes when the box is ticked and repeats how to opt out", async () => {
    submitSignup.mockReturnValue({ unwrap: () => Promise.resolve({ status: "received" }) });
    renderPage();
    await fillIn();
    await userEvent.click(screen.getByRole("checkbox"));
    await userEvent.click(screen.getByRole("button", { name: "Send" }));

    await waitFor(() => expect(screen.getByTestId("sms-signup-success")).toBeInTheDocument());
    expect(submitSignup.mock.calls[0][0].body.consent).toBe(true);
    expect(screen.getByText(/Reply STOP to any text to opt out/)).toBeInTheDocument();
  });

  it("shows the server's reason and keeps the form when the page is out of date", async () => {
    const detail = "This page is out of date. Reload it, then send the form again.";
    submitSignup.mockReturnValue({ unwrap: () => Promise.reject({ status: 409, data: { detail } }) });
    renderPage();
    await fillIn();
    await userEvent.click(screen.getByRole("button", { name: "Send" }));

    expect(await screen.findByTestId("sms-signup-error")).toHaveTextContent(detail);
    expect(screen.getByLabelText("Your name")).toHaveValue("Ravi Shah");
  });

  it("says plainly when there's no answer", async () => {
    submitSignup.mockReturnValue({ unwrap: () => Promise.reject({ status: undefined, data: "Network Error" }) });
    renderPage();
    await fillIn();
    await userEvent.click(screen.getByRole("button", { name: "Send" }));

    expect(await screen.findByTestId("sms-signup-error")).toHaveTextContent(SMS_SIGNUP_MESSAGES.couldNotSend);
  });

  it("disables the button while sending", () => {
    isLoading = true;
    renderPage();
    expect(screen.getByRole("button", { name: /sending/i })).toBeDisabled();
  });
});
