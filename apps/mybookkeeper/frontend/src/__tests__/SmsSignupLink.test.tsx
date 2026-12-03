import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import SmsSignupLink from "@/app/pages/SmsSignupLink";
import { SMS_CONSENT_CHECKBOX_LABEL, SMS_CONSENT_VERSION } from "@mybookkeeper/api-client/constants/smsConsent";
import { SMS_SIGNUP_LINK_INVALID_MESSAGE } from "@mybookkeeper/api-client/constants/textSignupLink";

const INVALID = { status: 404, data: { detail: SMS_SIGNUP_LINK_INVALID_MESSAGE } };

const check = vi.fn();
const submitLinked = vi.fn();
vi.mock("@mybookkeeper/api-client/store/smsConsentsApi", () => ({
  useCheckSmsSignupLinkQuery: (...args: unknown[]) => check(...args),
  useSubmitLinkedSmsSignupMutation: () => [submitLinked, { isLoading: false }],
}));

function renderPage(path = "/sms-signup/tok123") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/sms-signup/:token" element={<SmsSignupLink />} />
      </Routes>
    </MemoryRouter>,
  );
}

const valid = { isLoading: false, isFetching: false, isError: false, error: undefined, refetch: vi.fn() };

beforeEach(() => {
  vi.clearAllMocks();
  check.mockReturnValue(valid);
  submitLinked.mockReturnValue({ unwrap: () => Promise.resolve({ status: "received" }) });
});
afterEach(cleanup);

describe("SmsSignupLink", () => {
  it("asks only for the number and the unchecked box", () => {
    renderPage();
    expect(check).toHaveBeenCalledWith("tok123", { skip: false });
    expect(screen.queryByLabelText("Your name")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Mobile number")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: SMS_CONSENT_CHECKBOX_LABEL })).not.toBeChecked();
  });

  it("sends the answer through the link and thanks the tenant", async () => {
    renderPage();
    await userEvent.type(screen.getByLabelText("Mobile number"), "(713) 555-0100");
    await userEvent.click(screen.getByRole("checkbox"));
    await userEvent.click(screen.getByRole("button", { name: "Send" }));

    await waitFor(() => expect(screen.getByTestId("sms-signup-success")).toBeInTheDocument());
    expect(submitLinked).toHaveBeenCalledWith({
      token: "tok123",
      body: { mobile_phone: "(713) 555-0100", consent: true, consent_version: SMS_CONSENT_VERSION },
      turnstileToken: "",
    });
  });

  it("sends a no just the same when the box is left unticked", async () => {
    renderPage();
    await userEvent.type(screen.getByLabelText("Mobile number"), "(713) 555-0100");
    await userEvent.click(screen.getByRole("button", { name: "Send" }));

    await waitFor(() => expect(screen.getByTestId("sms-signup-success")).toHaveTextContent("didn't agree"));
    expect(submitLinked.mock.calls[0][0].body.consent).toBe(false);
  });

  it("shows the error and no form for an expired or used link", () => {
    check.mockReturnValue({ ...valid, isError: true, error: INVALID });
    renderPage();
    expect(screen.getByTestId("sms-signup-link-invalid")).toHaveTextContent(SMS_SIGNUP_LINK_INVALID_MESSAGE);
    expect(screen.queryByTestId("sms-signup-form")).not.toBeInTheDocument();
  });

  it("shows the server's words when the link stops working before the answer is sent", async () => {
    submitLinked.mockReturnValue({ unwrap: () => Promise.reject(INVALID) });
    renderPage();
    await userEvent.type(screen.getByLabelText("Mobile number"), "(713) 555-0100");
    await userEvent.click(screen.getByRole("button", { name: "Send" }));

    expect(await screen.findByTestId("sms-signup-error")).toHaveTextContent(SMS_SIGNUP_LINK_INVALID_MESSAGE);
    expect(screen.queryByTestId("sms-signup-success")).not.toBeInTheDocument();
  });

  it("shows a skeleton while the link is checked, and a retry when the check fails", async () => {
    check.mockReturnValue({ ...valid, isLoading: true });
    const { unmount } = renderPage();
    expect(screen.getByTestId("sms-signup-form-skeleton")).toBeInTheDocument();
    unmount();

    check.mockReturnValue({ ...valid, isError: true, error: { status: 500, data: {} } });
    renderPage();
    expect(screen.queryByTestId("sms-signup-link-invalid")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /retry|try again/i }));
    expect(valid.refetch).toHaveBeenCalled();
  });
});
