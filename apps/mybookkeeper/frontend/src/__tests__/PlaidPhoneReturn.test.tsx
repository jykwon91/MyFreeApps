import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { PLAID_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/plaidMessages";
import PlaidPhoneReturn from "@/app/pages/PlaidPhoneReturn";

function renderAtReturn() {
  return render(
    <MemoryRouter initialEntries={["/mobile/plaid-oauth?oauth_state_id=test-state"]}>
      <Routes>
        <Route path="/mobile/plaid-oauth" element={<PlaidPhoneReturn />} />
        <Route path="/financial-accounts" element={<p>accounts page</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("PlaidPhoneReturn", () => {
  it("says to finish in the app", () => {
    renderAtReturn();
    expect(screen.getByRole("heading", { level: 1, name: MSG.phoneReturnTitle })).toBeInTheDocument();
    expect(screen.getByText(MSG.phoneReturnBody)).toBeInTheDocument();
  });

  it("links to Financial Accounts on the website", () => {
    renderAtReturn();
    expect(screen.getByRole("link", { name: MSG.phoneReturnLink })).toHaveAttribute("href", "/financial-accounts");
  });
});
