import { describe, it, expect, afterEach } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import About from "@/app/pages/About";
import { SMS_CONSENT_DISCLOSURE } from "@mybookkeeper/api-client/constants/smsConsent";

function renderPage() {
  return render(
    <MemoryRouter>
      <About />
    </MemoryRouter>,
  );
}

afterEach(cleanup);

describe("About", () => {
  it("names the business and says what it does", () => {
    renderPage();
    expect(screen.getByRole("heading", { level: 1, name: "About MyBookkeeper" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "What it does" })).toBeInTheDocument();
    expect(screen.getByText("Business name").nextElementSibling).toHaveTextContent("MyBookkeeper");
  });

  it("describes the texts in the sign-up page's words and links to it", () => {
    renderPage();
    for (const sentence of SMS_CONSENT_DISCLOSURE) {
      expect(screen.getByText(sentence)).toBeInTheDocument();
    }
    expect(screen.getByRole("link", { name: "text sign-up page" })).toHaveAttribute("href", "/sms-signup");
  });

  it("links to the Privacy Policy and Terms", () => {
    renderPage();
    const privacy = screen.getAllByRole("link", { name: "Privacy Policy" }).map((link) => link.getAttribute("href"));
    expect(privacy).toContain("/privacy");
    const terms = screen.getAllByRole("link", { name: "Terms of Service" }).map((link) => link.getAttribute("href"));
    expect(terms).toContain("/terms");
  });

  it("has no email address, street address or personal details", () => {
    const { container } = renderPage();
    const text = container.textContent ?? "";
    expect(text).not.toMatch(/@[a-z0-9-]+\.[a-z]/i);
    expect(text).not.toMatch(/\d+\s+\w+\s+(Street|St|Avenue|Ave|Road|Rd|Drive|Dr|Lane|Ln)\b/);
    const mailto = screen.queryAllByRole("link").filter((link) => link.getAttribute("href")?.startsWith("mailto:"));
    expect(mailto).toHaveLength(0);
  });
});
