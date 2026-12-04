import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { PlaidLinkOptionsWithLinkToken } from "react-plaid-link";
import PlaidOAuthReturn from "@/app/pages/PlaidOAuthReturn";
import { PLAID_LINK_SESSION_STORAGE_KEY } from "@/shared/lib/session-storage-keys";

let linkOptions: PlaidLinkOptionsWithLinkToken | null = null;
vi.mock("react-plaid-link", () => ({
  usePlaidLink: (options: PlaidLinkOptionsWithLinkToken) => {
    linkOptions = options;
    return { open: vi.fn(), ready: false, error: null, exit: vi.fn() };
  },
}));
vi.mock("@mybookkeeper/api-client/store/plaidApi", () => ({
  useCreatePlaidLinkTokenMutation: () => [vi.fn()],
  useMarkPlaidItemReconnectedMutation: () => [vi.fn()],
}));

function renderPage(): void {
  render(
    <MemoryRouter>
      <PlaidOAuthReturn />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  linkOptions = null;
  localStorage.clear();
});
afterEach(cleanup);

describe("PlaidOAuthReturn", () => {
  it("gives Link nothing to resume without a saved session, and says so", () => {
    renderPage();

    expect(screen.getByTestId("plaid-oauth-no-session")).toBeInTheDocument();
    expect(linkOptions?.token).toBeNull();
    expect(linkOptions?.receivedRedirectUri).toBeUndefined();
  });

  it("resumes the saved session with the address the bank returned", () => {
    localStorage.setItem(PLAID_LINK_SESSION_STORAGE_KEY, JSON.stringify({ linkToken: "link-1", itemId: null }));

    renderPage();

    expect(screen.getByTestId("plaid-oauth-resuming")).toBeInTheDocument();
    expect(linkOptions?.token).toBe("link-1");
    expect(linkOptions?.receivedRedirectUri).toBe(window.location.href);
  });
});
