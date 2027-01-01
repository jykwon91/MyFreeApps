/**
 * A viewer's write is refused with a 403, so the money screens don't offer one: each control that
 * saves, edits, removes, connects or starts something is absent for a viewer and present for anyone
 * who can write. The rest of each screen (what it shows) stays.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import BudgetCategoryRow from "@/app/features/budget/BudgetCategoryRow";
import ConnectedBankRow from "@/app/features/financial-accounts/plaid/ConnectedBankRow";
import FinancialAccountRow from "@/app/features/financial-accounts/FinancialAccountRow";
import FinancialAccountsBody from "@/app/features/financial-accounts/FinancialAccountsBody";
import HoldingActions from "@/app/features/holdings/HoldingActions";
import HoldingsBody from "@/app/features/holdings/HoldingsBody";
import MortgagesListBody from "@/app/features/mortgages/MortgagesListBody";
import PropertyValueAction from "@/app/features/net-worth/PropertyValueAction";
import SavingsIdeaActions from "@/app/features/savings/SavingsIdeaActions";
import SavingsResearchNowButton from "@/app/features/savings/SavingsResearchNowButton";
import SavingsResearchToggle from "@/app/features/savings/SavingsResearchToggle";
import ArchivedSpendingCategoryRow from "@/app/features/spending-categories/ArchivedSpendingCategoryRow";
import SpendingCategoriesBody from "@/app/features/spending-categories/SpendingCategoriesBody";
import SpendingCategoryRow from "@/app/features/spending-categories/SpendingCategoryRow";
import FinancialAccounts from "@/app/pages/FinancialAccounts";
import Investments from "@/app/pages/Investments";
import Mortgages from "@/app/pages/Mortgages";
import type { BudgetMonth } from "@mybookkeeper/api-client/types/budget/budget-month";
import type { BudgetLine } from "@mybookkeeper/api-client/types/budget/budget-line";
import type { Holding } from "@mybookkeeper/api-client/types/investments/holding";
import type { Mortgage } from "@mybookkeeper/api-client/types/mortgage/mortgage";
import type { NetWorth } from "@mybookkeeper/api-client/types/net-worth/net-worth";
import type { NetWorthLine } from "@mybookkeeper/api-client/types/net-worth/net-worth-line";
import type { PlaidItem } from "@mybookkeeper/api-client/types/plaid/plaid-item";
import type { SavingsOverview } from "@mybookkeeper/api-client/types/savings/savings-overview";
import type { SpendingCategory } from "@mybookkeeper/api-client/types/spending-category/SpendingCategory";
import { aFinancialAccount } from "@/test/financial-account-fixture";
import { NO_FINANCIAL_ACCOUNTS } from "@/test/empty-financial-accounts";
import { BUDGET_MESSAGES } from "@mybookkeeper/api-client/constants/budgetMessages";
import { HOLDINGS_MESSAGES } from "@mybookkeeper/api-client/constants/holdingsMessages";
import { NET_WORTH_MESSAGES } from "@mybookkeeper/api-client/constants/netWorthMessages";
import { SAVINGS_MESSAGES } from "@mybookkeeper/api-client/constants/savingsMessages";
import BudgetBody from "@/app/features/budget/BudgetBody";
import NetWorthBody from "@/app/features/net-worth/NetWorthBody";
import SavingsBody from "@/app/features/savings/SavingsBody";
import { restoreApi, stubApi } from "@/test/api-stub";
import { renderWithStore } from "@/test/render-with-store";

const role = vi.hoisted(() => ({ canWrite: true }));
vi.mock("@/shared/hooks/useOrgRole", () => ({ useCanWrite: () => role.canWrite }));
// The market panel under the mortgage list reads other endpoints; this file is about the page's own controls.
vi.mock("@/app/features/mortgages/MortgageRateWatchSection", () => ({ default: () => null }));

const BUDGET_LINE: BudgetLine = {
  spending_category_id: "c1", name: "Groceries", is_archived: false, budget_cents: 50_000,
  budget_effective_month: "2026-11", spent_cents: 20_000, refunded_cents: 0, remaining_cents: 30_000,
  percent_used: 40, is_over_budget: false,
};

const PROPERTY_LINE: NetWorthLine = {
  source: "property", id: "p1", name: "Elm St", detail: "1 Elm St", amount_cents: null, currency: "USD",
  as_of: null, is_stale: false, in_total: false,
};

const BANK: PlaidItem = {
  id: "item-1", institution_name: "Chase", status: "active", error_code: null, last_synced_at: null,
  investments_status: null, holdings_synced_at: null, account_count: 2, created_at: "2026-11-23T00:00:00Z",
};

const MANUAL_HOLDING: Holding = {
  id: "h1", financial_account_id: "a1", account_name: "Brokerage", is_manual: true, security_id: "s1",
  ticker_symbol: "VTI", name: "Vanguard Total Stock", security_type: "etf", quantity: "10", price: "250",
  price_as_of: "2026-11-24", is_price_stale: false, value_cents: 250_000, cost_basis_cents: null,
  gain_loss_cents: null, gain_loss_percent: null, currency: "USD",
};

const MORTGAGE: Mortgage = {
  id: "m1", user_id: "u1", organization_id: "o1", property_id: "p1", property_name: "Elm St",
  source_document_id: null, lender: "Rocket", account_number: null, current_balance_cents: 200_000,
  statement_date: null, original_principal_cents: null, interest_rate: "6.5", rate_type: "fixed",
  fixed_until: null, maturity_date: null, term_months: null, monthly_principal_cents: null,
  monthly_interest_cents: null, monthly_escrow_cents: null, notes: null,
  created_at: "2026-11-01T00:00:00Z", updated_at: "2026-11-01T00:00:00Z",
};

const NO_GROUPS: NetWorth = { currency: "USD", as_of: "2026-11-01", assets_cents: 0, liabilities_cents: 0, net_cents: 0, groups: [] };

const NO_LINES: BudgetMonth = {
  month: "2026-11", currency: "USD", lines: [], uncategorized_spent_cents: 0,
  totals: { budgeted_cents: null, spent_cents: 0, remaining_cents: null, percent_used: null, is_over_budget: false },
};

const CATEGORY: SpendingCategory = {
  id: "s1", organization_id: "o1", name: "Dining", is_default: false, archived_at: null,
  created_at: "2026-11-01T00:00:00Z", updated_at: "2026-11-01T00:00:00Z",
};

const ARCHIVED: SpendingCategory = { ...CATEGORY, id: "s2", name: "Old", archived_at: "2026-11-02T00:00:00Z" };

function inRouter(element: React.ReactElement) {
  render(<MemoryRouter>{element}</MemoryRouter>);
}

beforeEach(() => {
  role.canWrite = true;
});
afterEach(() => {
  cleanup();
  restoreApi();
});

describe.each([
  { who: "someone who can write", canWrite: true },
  { who: "a viewer", canWrite: false },
])("write controls for $who", ({ canWrite }) => {
  const shown = canWrite ? "shows" : "hides";
  function expectControl(testId: string) {
    if (canWrite) expect(screen.getByTestId(testId)).toBeInTheDocument();
    else expect(screen.queryByTestId(testId)).not.toBeInTheDocument();
  }

  beforeEach(() => {
    role.canWrite = canWrite;
  });

  it(`${shown} the property value button on Net Worth`, () => {
    inRouter(<PropertyValueAction line={PROPERTY_LINE} />);
    expectControl("net-worth-edit-value");
  });

  it(`${shown} the budget edit link and keeps the row`, () => {
    inRouter(<ul><BudgetCategoryRow line={BUDGET_LINE} currency="USD" month="2026-11" /></ul>);
    expectControl("budget-edit");
    expect(screen.getByTestId("budget-line-c1")).toHaveTextContent("Groceries");
  });

  it(`${shown} the savings buttons`, () => {
    renderWithStore(
      <>
        <SavingsResearchNowButton runInProgress={false} limitReached={false} />
        <SavingsResearchToggle turnOn={false} />
        <SavingsIdeaActions ideaId="i1" />
      </>,
      "/savings",
    );
    for (const testId of ["savings-research-now", "savings-turn-off", "savings-idea-done", "savings-idea-dismiss"]) {
      expectControl(testId);
    }
  });

  it(`${shown} Edit and Remove on a hand-entered holding`, () => {
    render(<HoldingActions holding={MANUAL_HOLDING} onEdit={vi.fn()} onRemove={vi.fn()} />);
    expectControl("holding-edit");
    expectControl("holding-remove");
  });

  it("says where a synced holding comes from, to anyone", () => {
    render(<HoldingActions holding={{ ...MANUAL_HOLDING, is_manual: false }} onEdit={vi.fn()} onRemove={vi.fn()} />);
    expect(screen.getByText("Synced from your bank")).toBeInTheDocument();
  });

  it(`${shown} Update balance and Edit on an account, and keeps its transactions link`, () => {
    inRouter(<FinancialAccountRow account={aFinancialAccount()} onEdit={vi.fn()} onUpdateBalance={vi.fn()} />);
    expectControl("financial-account-update-balance");
    expectControl("financial-account-edit");
    expect(screen.getByTestId("financial-account-transactions")).toBeInTheDocument();
  });

  it(`${shown} the bank's Sync now and Disconnect, and keeps its status`, () => {
    renderWithStore(
      <ConnectedBankRow item={BANK} onReconnect={vi.fn()} onAddInvestments={vi.fn()} isReconnecting={false} />,
      "/financial-accounts",
    );
    expectControl("connected-bank-sync");
    expectControl("connected-bank-disconnect");
    expect(screen.getByTestId("connected-bank-status")).toBeInTheDocument();
  });

  it(`${shown} the mortgage edit link and keeps the loan`, () => {
    render(<MortgagesListBody mode="list" mortgages={[MORTGAGE]} onEdit={vi.fn()} />);
    if (canWrite) expect(screen.getByRole("button", { name: "Elm St" })).toBeInTheDocument();
    else expect(screen.queryByRole("button", { name: "Elm St" })).not.toBeInTheDocument();
    expect(screen.getByTestId("mortgage-item-m1")).toHaveTextContent("Elm St");
  });

  it(`${shown} Rename, Archive and Restore on spending categories`, () => {
    renderWithStore(
      <>
        <SpendingCategoryRow category={CATEGORY} />
        <ArchivedSpendingCategoryRow category={ARCHIVED} />
      </>,
      "/spending-categories",
    );
    expectControl("archive-btn-s1");
    expectControl("restore-btn-s2");
    if (canWrite) expect(screen.getByRole("button", { name: "Rename" })).toBeInTheDocument();
    else expect(screen.queryByRole("button", { name: "Rename" })).not.toBeInTheDocument();
  });

  it(`${shown} the new-category form`, () => {
    renderWithStore(
      <SpendingCategoriesBody data={{ items: [CATEGORY] }} isLoading={false} isError={false} isFetching={false} onRetry={vi.fn()} />,
      "/spending-categories",
    );
    expect(screen.getByText("Dining")).toBeInTheDocument();
    if (canWrite) expect(screen.getByRole("textbox")).toBeInTheDocument();
    else expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it(`${shown} the page buttons on Financial Accounts`, async () => {
    stubApi((path) => (path === "/financial-accounts" ? NO_FINANCIAL_ACCOUNTS : []));
    renderWithStore(<FinancialAccounts />, "/financial-accounts");
    await screen.findByText(canWrite ? "Add your first account" : "No accounts yet.");
    expectControl("add-financial-account-button");
    expectControl("connect-bank-button");
  });

  it(`${shown} Add mortgage`, async () => {
    stubApi((path) => (path === "/mortgages" ? { items: [MORTGAGE], total: 1, has_more: false } : []));
    renderWithStore(<Mortgages />, "/mortgages");
    await screen.findByTestId("mortgage-item-m1");
    expectControl("add-mortgage-button");
  });

  it(`${shown} Add holding on Investments`, async () => {
    const brokerage = aFinancialAccount({ id: "a1", name: "Brokerage", account_type: "brokerage" });
    stubApi((path) => {
      if (path === "/financial-accounts") return { items: [brokerage], totals: [] };
      if (path === "/holdings") {
        return {
          financial_account_id: null, currency: "USD", holdings: [MANUAL_HOLDING], allocation: [],
          totals: { value_cents: 250_000, known_value_cents: 250_000, unpriced_count: 0, cost_basis_cents: null, gain_loss_cents: null, gain_loss_percent: null },
        };
      }
      return [];
    });
    renderWithStore(<Investments />, "/investments");
    await screen.findByTestId("holdings-totals");
    expectControl("add-holding-button");
  });
});

describe("an empty list says nothing about adding, to a viewer", () => {
  beforeEach(() => {
    role.canWrite = false;
  });

  it("holdings", () => {
    render(
      <HoldingsBody
        data={{ financial_account_id: null, currency: "USD", holdings: [], allocation: [], totals: { value_cents: 0, known_value_cents: 0, unpriced_count: 0, cost_basis_cents: null, gain_loss_cents: null, gain_loss_percent: null } }}
        isLoading={false} isError={false} isRetrying={false} onRetry={vi.fn()} canAddManually onAdd={vi.fn()} onEdit={vi.fn()} onRemove={vi.fn()}
      />,
    );
    expect(screen.getByText("No holdings yet.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /add your first holding/i })).not.toBeInTheDocument();
  });

  it("financial accounts", () => {
    render(
      <FinancialAccountsBody
        data={NO_FINANCIAL_ACCOUNTS} isLoading={false} isError={false} isRetrying={false} onRetry={vi.fn()}
        onAdd={vi.fn()} onEdit={vi.fn()} onUpdateBalance={vi.fn()}
      />,
    );
    expect(screen.getByText("No accounts yet.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /add your first account/i })).not.toBeInTheDocument();
  });

  it("net worth tells a viewer who can add, with no Add button", () => {
    render(<NetWorthBody data={NO_GROUPS} isLoading={false} isError={false} isRetrying={false} onRetry={vi.fn()} onAddAccount={vi.fn()} />);
    expect(screen.getByText(NET_WORTH_MESSAGES.emptyViewer)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: NET_WORTH_MESSAGES.emptyAction })).not.toBeInTheDocument();
  });

  it("budget tells a viewer who can add, with no Add button", () => {
    render(<BudgetBody data={NO_LINES} isLoading={false} isError={false} isRetrying={false} onRetry={vi.fn()} onAddCategory={vi.fn()} />);
    expect(screen.getByText(BUDGET_MESSAGES.emptyViewer)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: BUDGET_MESSAGES.emptyAction })).not.toBeInTheDocument();
  });

  it("investments with no accounts sends a viewer nowhere", async () => {
    stubApi((path) => (path === "/financial-accounts" ? { items: [], totals: [] } : []));
    renderWithStore(<Investments />, "/investments");
    expect(await screen.findByText(HOLDINGS_MESSAGES.noAccountsViewer)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: HOLDINGS_MESSAGES.noAccountsAction })).not.toBeInTheDocument();
  });

  it("savings off, and a first run with no ideas, don't name a button the viewer lacks", () => {
    const overview: SavingsOverview = {
      research_enabled: false, total_savings_low_cents: 0, total_savings_high_cents: 0, last_researched_at: null,
      next_research_due_at: null, run_in_progress: false, latest_run: null, manual_runs_left: 3, manual_run_limit: 3,
      next_manual_run_at: null, ideas: [],
    };
    const props = { isLoading: false, isError: false, isRetrying: false, onRetry: vi.fn(), category: null, onCategoryChange: vi.fn() };
    renderWithStore(<SavingsBody {...props} data={overview} />, "/savings");
    expect(screen.getByTestId("savings-off")).toHaveTextContent(SAVINGS_MESSAGES.offBodyViewer);
    expect(screen.queryByTestId("savings-turn-on")).not.toBeInTheDocument();
    expect(screen.queryByText(SAVINGS_MESSAGES.offTitle)).not.toBeInTheDocument();
    cleanup();
    renderWithStore(<SavingsBody {...props} data={{ ...overview, research_enabled: true }} />, "/savings");
    expect(screen.getByText(SAVINGS_MESSAGES.emptyFirstRunViewer)).toBeInTheDocument();
  });

  it("mortgages", () => {
    render(<MortgagesListBody mode="empty" mortgages={[]} onEdit={vi.fn()} />);
    expect(screen.getByTestId("mortgages-empty")).toHaveTextContent("No mortgages yet.");
    expect(screen.getByTestId("mortgages-empty")).not.toHaveTextContent(/add one/i);
  });
});
