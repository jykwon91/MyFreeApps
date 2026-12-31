import { describe, it, expect } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { BrowserRouter } from "react-router-dom";
import { PRIVACY_POLICY } from "@mybookkeeper/api-client/constants/legal/privacyPolicy";
import { SUPPORT_EMAIL, SUPPORT_EMAIL_URL } from "@mybookkeeper/api-client/constants/legal/supportContact";
import PrivacyPolicy from "@/app/pages/PrivacyPolicy";

function renderPrivacyPolicy() {
  return render(
    <BrowserRouter>
      <PrivacyPolicy />
    </BrowserRouter>,
  );
}

describe("PrivacyPolicy — rendering", () => {
  it("renders the page heading", () => {
    renderPrivacyPolicy();
    expect(screen.getByRole("heading", { name: /privacy policy/i })).toBeInTheDocument();
  });

  it("renders the last-updated date", () => {
    renderPrivacyPolicy();
    expect(screen.getByText(new RegExp(PRIVACY_POLICY.lastUpdated))).toBeInTheDocument();
    expect(PRIVACY_POLICY.lastUpdated).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("says the phone app asks before sending documents to Anthropic", () => {
    renderPrivacyPolicy();
    expect(screen.getByText(/The phone app asks your permission before sending any/)).toBeInTheDocument();
  });

  it("names every kind of content sent to Anthropic", () => {
    renderPrivacyPolicy();
    expect(screen.getByText(/Gmail emails and attachments/)).toBeInTheDocument();
    expect(screen.getByText(/Mortgage statements, insurance policies and utility bills/)).toBeInTheDocument();
    expect(screen.getByText(/Lease templates you upload/)).toBeInTheDocument();
    expect(screen.getByText(/Your tax data/)).toBeInTheDocument();
    expect(screen.getByText(/for a spam check/)).toBeInTheDocument();
    expect(screen.getByText(/A summary of your spending, if you turn on daily savings research/)).toBeInTheDocument();
  });

  it("says what an error report holds, how long it's kept, and that it's in the export", () => {
    renderPrivacyPolicy();
    expect(screen.getByRole("heading", { name: /error reports$/i })).toBeInTheDocument();
    expect(screen.getByText(/the kind of screen it happened on \(never its\s+address\)/)).toBeInTheDocument();
    expect(screen.getByText(/or after your sign-in has lapsed, isn't tied to anyone/)).toBeInTheDocument();
    expect(
      screen.getByText(
        /Reports that aren't tied to an account \(sent\s+before you signed in, or when sign-in had lapsed\) are deleted after 30 days, or sooner\s+when the oldest make room for new ones/,
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(/error reports tied to your account \(without their code locations\)/)).toBeInTheDocument();
  });

  it("says the whole reminder text goes to Twilio, and what it holds", () => {
    renderPrivacyPolicy();
    expect(screen.getByRole("heading", { name: /twilio \(text messages\)/i })).toBeInTheDocument();
    expect(screen.getByText(/mobile number\s+and the whole message are sent to Twilio/)).toBeInTheDocument();
    expect(screen.getByText(/the amount and due date, the landlord's payment\s+instructions and the landlord's first name/)).toBeInTheDocument();
    expect(screen.getByText(/a text goes only to a mobile number whose latest sign-up on our text sign-up page agreed to texts/)).toBeInTheDocument();
  });

  it("says tenants' replies are emailed to the landlord, and what is kept", () => {
    renderPrivacyPolicy();
    expect(
      screen.getByText(/we email\s+it to the landlord whose reminder text went to that number/),
    ).toBeInTheDocument();
    expect(screen.getByText(/and we never download pictures sent with it/)).toBeInTheDocument();
    expect(screen.getByText(/we email the reply to you and don't store it/)).toBeInTheDocument();
    expect(screen.getByText("Reminder text lookup codes")).toBeInTheDocument();
    expect(screen.getByText(/only used to match tenants' replies to texts from the last 120 days/)).toBeInTheDocument();
  });

  it("says a texted STOP or START is kept, and what of it", () => {
    renderPrivacyPolicy();
    expect(
      screen.getByText(/If you text STOP or START to the number rent reminders come from, we keep that as your newest answer/),
    ).toBeInTheDocument();
    expect(screen.getByText(/A START only turns texts back on for a number that agreed on the sign-up page before/)).toBeInTheDocument();
    expect(screen.getByText(/including a no and a texted STOP or START/)).toBeInTheDocument();
    expect(screen.getByText(/We don't keep the reply \(only a STOP or START, as described above\)/)).toBeInTheDocument();
  });

  it("covers tenant data and when deletion is refused", () => {
    renderPrivacyPolicy();
    expect(screen.getByRole("heading", { name: /people you rent to/i })).toBeInTheDocument();
    expect(screen.getByText(/we\s+can't delete the account yet/)).toBeInTheDocument();
  });

  it("renders the Who we are section", () => {
    renderPrivacyPolicy();
    expect(screen.getByRole("heading", { name: /who we are/i })).toBeInTheDocument();
  });

  it("renders the What we collect section", () => {
    renderPrivacyPolicy();
    expect(screen.getByRole("heading", { name: /what we collect/i })).toBeInTheDocument();
  });

  it("renders the Why we collect it section", () => {
    renderPrivacyPolicy();
    expect(screen.getByRole("heading", { name: /why we collect/i })).toBeInTheDocument();
  });

  it("renders the Where your data is stored section", () => {
    renderPrivacyPolicy();
    expect(screen.getByRole("heading", { name: /where your data/i })).toBeInTheDocument();
  });

  it("renders the How long we keep it section", () => {
    renderPrivacyPolicy();
    expect(screen.getByRole("heading", { name: /how long/i })).toBeInTheDocument();
  });

  it("names Twilio for text messages and links to the Terms opt-out section", () => {
    renderPrivacyPolicy();
    const heading = screen.getByRole("heading", { name: /twilio \(text messages\)/i });
    const block = heading.parentElement;
    expect(block?.textContent ?? "").toMatch(/never sold, rented or shared/i);
    const link = screen.getByRole("link", { name: /^text messages$/i });
    expect(link).toHaveAttribute("href", "/terms#text-messages");
  });

  it("says what a text sign-up stores, who sees it and how long it's kept", () => {
    renderPrivacyPolicy();
    const heading = screen.getByRole("heading", { name: /^text message sign-ups$/i });
    const paragraph = heading.nextElementSibling?.textContent ?? "";
    expect(paragraph).toMatch(/a no is kept\s+too/);
    expect(paragraph).toMatch(/the exact wording you were shown/);
    expect(paragraph).toMatch(/only the account that sends MyBookkeeper's\s+texts can see/);
    expect(screen.getByRole("link", { name: /text sign-up\s+page/i })).toHaveAttribute("href", "/sms-signup");
    expect(screen.getByText(/kept as the record of each answer/)).toBeInTheDocument();
  });

  it("never shares mobile numbers or text consent for marketing", () => {
    renderPrivacyPolicy();
    const block = screen.getByRole("heading", { name: /twilio \(text messages\)/i }).parentElement;
    const text = block?.textContent ?? "";
    expect(text).toMatch(/No mobile information is shared with third parties\s+or affiliates for marketing/);
    expect(text).toMatch(/opt-in data\s+and consent are not shared with any third parties/);
  });

  it("renders the Who we share your data with section", () => {
    renderPrivacyPolicy();
    expect(screen.getByRole("heading", { name: /who we share/i })).toBeInTheDocument();
  });

  it("renders the Your rights section", () => {
    renderPrivacyPolicy();
    expect(screen.getByRole("heading", { name: /your rights/i })).toBeInTheDocument();
  });

  it("renders the Security measures section", () => {
    renderPrivacyPolicy();
    expect(screen.getByRole("heading", { name: /security measures/i })).toBeInTheDocument();
  });

  it("renders the Cookies section", () => {
    renderPrivacyPolicy();
    expect(screen.getByRole("heading", { name: /cookies/i })).toBeInTheDocument();
  });

  it("renders the Children section", () => {
    renderPrivacyPolicy();
    expect(screen.getByRole("heading", { name: /children/i })).toBeInTheDocument();
  });

  it("renders the Changes section", () => {
    renderPrivacyPolicy();
    expect(screen.getAllByRole("heading", { name: /changes/i }).length).toBeGreaterThan(0);
  });

  it("names Plaid as a processor, links its privacy policy and says what it receives", () => {
    renderPrivacyPolicy();
    const heading = screen.getByRole("heading", { name: /plaid \(bank connections\)/i });
    const paragraph = heading.nextElementSibling as HTMLElement;
    expect(paragraph.textContent).toMatch(/Plaid Link/);
    expect(paragraph.textContent).toMatch(/Plaid collects that sign-in directly from you/);
    const link = within(paragraph).getByRole("link", { name: /^privacy policy$/i });
    expect(link).toHaveAttribute("href", "https://plaid.com/legal/");
  });

  it("says how to disconnect a bank and what disconnecting and deleting do", () => {
    renderPrivacyPolicy();
    const paragraph = screen.getByRole("heading", { name: /plaid \(bank connections\)/i }).nextElementSibling?.nextElementSibling;
    expect(paragraph?.textContent).toMatch(/choose\s+Disconnect on the bank under Financial Accounts/);
    expect(paragraph?.textContent).toMatch(/we ask Plaid to remove your connections too/);
    expect(screen.getByText(/The accounts, balances and transactions already pulled stay in your books, but stop syncing/)).toBeInTheDocument();
  });

  it("says what is stored from a bank connection and that its token is encrypted", () => {
    renderPrivacyPolicy();
    expect(screen.getByRole("heading", { name: /bank connections \(optional\)/i })).toBeInTheDocument();
    expect(screen.getByText(/A Plaid access token for the connection \(encrypted at rest\)/)).toBeInTheDocument();
    expect(screen.getByText(/never sees or stores your bank username or password/)).toBeInTheDocument();
  });

  it("links the support email wherever it names the support contact, and no longer says it is being set up", () => {
    const { container } = renderPrivacyPolicy();
    const links = screen.getAllByRole("link", { name: SUPPORT_EMAIL });
    expect(links.length).toBe(3);
    expect(screen.queryByText(/jasonykwon91/i)).toBeNull();
    expect(SUPPORT_EMAIL_URL).toBe("mailto:mybookkeeper6@gmail.com");
    for (const link of links) expect(link).toHaveAttribute("href", SUPPORT_EMAIL_URL);
    expect(container.textContent).not.toMatch(/support email is being set up/);
  });

  it("opens the support email without a new tab", () => {
    renderPrivacyPolicy();
    expect(screen.getAllByRole("link", { name: SUPPORT_EMAIL })[0]).not.toHaveAttribute("target");
  });
});
