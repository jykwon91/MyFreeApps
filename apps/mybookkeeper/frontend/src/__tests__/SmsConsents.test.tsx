import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import SmsConsents from "@/app/pages/SmsConsents";
import type { SmsConsent } from "@mybookkeeper/api-client/types/sms/sms-consent";

interface QueryState {
  data?: SmsConsent[];
  error?: unknown;
  isLoading: boolean;
  isFetching: boolean;
  refetch: () => void;
}

let state: QueryState;
vi.mock("@mybookkeeper/api-client/store/smsConsentsApi", () => ({
  useGetSmsConsentsQuery: () => state,
}));

function consent(overrides: Partial<SmsConsent>): SmsConsent {
  return {
    id: "c1",
    source: "web_form",
    signup_name: "Ravi Shah",
    signup_phone: "+17135550100",
    consented: true,
    consent_version: "2026-11-30",
    created_at: "2026-11-30T15:04:00Z",
    ...overrides,
  };
}

function renderPage() {
  return render(
    <MemoryRouter>
      <SmsConsents />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  state = { isLoading: false, isFetching: false, refetch: vi.fn() };
});
afterEach(cleanup);

describe("SmsConsents", () => {
  it("shows a skeleton shaped like the cards while loading", () => {
    state.isLoading = true;
    renderPage();
    expect(screen.getByTestId("sms-consents-skeleton")).toBeInTheDocument();
  });

  it("lists each answer with the number, the choice and the wording version", () => {
    state.data = [
      consent({ id: "c2", signup_name: "Ana Lopez", consented: false }),
      consent({ id: "c1" }),
    ];
    renderPage();

    const cards = screen.getAllByTestId("sms-consent-card");
    expect(cards).toHaveLength(2);
    expect(cards[0]).toHaveTextContent("Ana Lopez");
    expect(cards[0]).toHaveTextContent("Did not agree");
    expect(cards[1]).toHaveTextContent("Agreed to texts");
    expect(cards[1]).toHaveTextContent("(713) 555-0100");
    expect(cards[1]).toHaveTextContent("Sign-up page · wording version 2026-11-30");
  });

  it("shows a STOP or START texted back as a text reply, with the number and no name", () => {
    state.data = [
      consent({ id: "r2", source: "text_reply", signup_name: null, consent_version: null, consented: true }),
      consent({ id: "r1", source: "text_reply", signup_name: null, consent_version: null, consented: false }),
    ];
    renderPage();

    const [start, stop] = screen.getAllByTestId("sms-consent-card");
    expect(start).toHaveTextContent("(713) 555-0100");
    expect(start).toHaveTextContent("Replied by text to the reminder number");
    expect(start).toHaveTextContent("Texted START");
    expect(start).toHaveTextContent("Text reply");
    expect(start).not.toHaveTextContent("wording version");
    expect(stop).toHaveTextContent("Texted STOP");
    expect(stop).not.toHaveTextContent("Agreed to texts");
  });

  it("says the answers come from the public page, tenants' own links and texted replies", () => {
    state.data = [];
    renderPage();
    const link = screen.getByRole("link", { name: "text sign-up page" });
    expect(link).toHaveAttribute("href", "/sms-signup");
    expect(link.parentElement).toHaveTextContent(
      "Answers from the public text sign-up page and tenants' own sign-up links, and STOP or START replies, newest first. Each sign-up keeps the exact wording the person saw.",
    );
  });

  it("says so when there are none", () => {
    state.data = [];
    renderPage();
    expect(screen.getByText(/^No text sign-ups or replies yet\.$/)).toBeInTheDocument();
  });

  it("explains a refusal instead of offering a retry", () => {
    const detail = "Only the account that sends MyBookkeeper's texts can see text sign-ups.";
    state.error = { status: 403, data: { detail } };
    renderPage();
    expect(screen.getByTestId("sms-consents-forbidden")).toHaveTextContent(detail);
    expect(screen.queryByRole("button", { name: /retry/i })).toBeNull();
  });

  it("offers a retry when loading fails", () => {
    state.error = { status: 500, data: "boom" };
    renderPage();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
  });
});
