import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { BrowserRouter } from "react-router-dom";
import { TERMS_OF_SERVICE } from "@mybookkeeper/api-client/constants/legal/termsOfService";
import { SUPPORT_EMAIL, SUPPORT_EMAIL_URL } from "@mybookkeeper/api-client/constants/legal/supportContact";
import TermsOfService from "@/app/pages/TermsOfService";

function renderTermsOfService() {
  return render(
    <BrowserRouter>
      <TermsOfService />
    </BrowserRouter>,
  );
}

describe("TermsOfService — rendering", () => {
  it("renders the page heading", () => {
    renderTermsOfService();
    expect(screen.getByRole("heading", { name: /terms of service/i })).toBeInTheDocument();
  });

  it("renders the last-updated date", () => {
    renderTermsOfService();
    expect(screen.getByText(new RegExp(TERMS_OF_SERVICE.lastUpdated))).toBeInTheDocument();
    expect(TERMS_OF_SERVICE.lastUpdated).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("renders the Acceptance section", () => {
    renderTermsOfService();
    expect(screen.getByRole("heading", { name: /acceptance/i })).toBeInTheDocument();
  });

  it("renders the The service section", () => {
    renderTermsOfService();
    expect(screen.getByRole("heading", { name: /the service/i })).toBeInTheDocument();
  });

  it("renders the Your account section", () => {
    renderTermsOfService();
    expect(screen.getByRole("heading", { name: /your account/i })).toBeInTheDocument();
  });

  it("renders the Acceptable use section", () => {
    renderTermsOfService();
    expect(screen.getByRole("heading", { name: /acceptable use/i })).toBeInTheDocument();
  });

  it("renders the Text messages section with opt-out, help, frequency and rates", () => {
    renderTermsOfService();
    const heading = screen.getByRole("heading", { name: /^text messages$/i });
    const section = heading.closest("section");
    expect(section).not.toBeNull();
    const text = section?.textContent ?? "";
    expect(text).toMatch(/reply STOP/);
    expect(text).toMatch(/reply HELP/i);
    expect(text).toMatch(/START/);
    expect(text).toMatch(/to receive them again, if you agreed to texts on the text sign-up page before/);
    expect(text).toMatch(/We keep each STOP and START as your newest answer/);
    expect(text).toMatch(/we text back who we are, what the texts are and how to stop them/);
    expect(text).toMatch(/message frequency varies/i);
    expect(text).toMatch(/message and data rates may apply/i);
    expect(text).toMatch(/never shared/i);
    expect(text).toMatch(/one reminder before each rent\s+due date, usually 1 to 5 messages a month/);
    expect(text).toMatch(/Agreeing is optional and is never a\s+condition of renting/);
    expect(screen.getByRole("link", { name: /text sign-up page/i })).toHaveAttribute("href", "/sms-signup");
  });

  it("renders the Intellectual property section", () => {
    renderTermsOfService();
    expect(screen.getByRole("heading", { name: /intellectual property/i })).toBeInTheDocument();
  });

  it("renders the Termination section", () => {
    renderTermsOfService();
    expect(screen.getByRole("heading", { name: /termination/i })).toBeInTheDocument();
  });

  it("renders the Disclaimers section", () => {
    renderTermsOfService();
    expect(screen.getByRole("heading", { name: /disclaimers/i })).toBeInTheDocument();
  });

  it("renders the Limitation of liability section", () => {
    renderTermsOfService();
    expect(screen.getByRole("heading", { name: /limitation of liability/i })).toBeInTheDocument();
  });

  it("renders the Governing law section", () => {
    renderTermsOfService();
    expect(screen.getByRole("heading", { name: /governing law/i })).toBeInTheDocument();
  });

  it("renders the Changes section", () => {
    renderTermsOfService();
    expect(screen.getAllByRole("heading", { name: /changes/i }).length).toBeGreaterThan(0);
  });

  it("links the support email in Contact, and no longer says it is being set up", () => {
    const { container } = renderTermsOfService();
    expect(screen.queryByText(/jasonykwon91/i)).toBeNull();
    expect(SUPPORT_EMAIL_URL).toBe("mailto:mybookkeeper6@gmail.com");
    expect(screen.getByRole("link", { name: SUPPORT_EMAIL })).toHaveAttribute("href", SUPPORT_EMAIL_URL);
    expect(container.textContent).not.toMatch(/support email is being set up/);
    const mailtoLinks = screen
      .queryAllByRole("link")
      .filter((l) => l.getAttribute("href")?.startsWith("mailto:"));
    expect(mailtoLinks).toHaveLength(1);
  });
});
