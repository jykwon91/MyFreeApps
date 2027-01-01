import type { CashFlow } from "@mybookkeeper/api-client/types/cash-flow/cash-flow";
import type { CashFlowMonth } from "@mybookkeeper/api-client/types/cash-flow/cash-flow-month";
import type { CashFlowRange } from "@mybookkeeper/api-client/types/cash-flow/cash-flow-range";
import type { CashFlowScope } from "@mybookkeeper/api-client/types/cash-flow/cash-flow-scope";
import type { FinancialAccount } from "@mybookkeeper/api-client/types/financial-account/financial-account";
import type { MonthlyExpenseCategoryDetail } from "@mybookkeeper/api-client/types/monthly-expenses/monthly-expense-category-detail";
import type { MonthlyExpenseRange } from "@mybookkeeper/api-client/types/monthly-expenses/monthly-expense-range";
import type { MonthlyExpenses } from "@mybookkeeper/api-client/types/monthly-expenses/monthly-expenses";
import api from "@platform/core/lib/api";
import type { AxiosAdapter, AxiosResponse, InternalAxiosRequestConfig } from "axios";
import { anAccount } from "./financialAccountsServer";

export interface MoneyViewsServer {
  /** Answers for `GET /cash-flow`, picked by the range asked for. */
  cashFlow: Partial<Record<CashFlowRange, CashFlow>>;
  expenses: Partial<Record<MonthlyExpenseRange, MonthlyExpenses>>;
  /** Answers for `GET /monthly-expenses/category`, picked by "range:category". */
  details: Record<string, MonthlyExpenseCategoryDetail>;
  accounts: FinancialAccount[];
  failCashFlowWith: number | null;
  failExpensesWith: number | null;
  failDetailWith: number | null;
  failAccountsWith: number | null;
  /** Every request made, as "METHOD url" plus its params. */
  requests: string[];
  /** The params of every read of a kind, in order. */
  params: { cashFlow: Array<Record<string, string>>; expenses: Array<Record<string, string>>; detail: Array<Record<string, string>> };
  /** Reads with this key ("cash-flow:12m", "expenses:3m", "detail:6m:Test Heading 1") stay unanswered until `release`. */
  hold: (key: string) => void;
  release: (key: string) => void;
}

export function aCashFlowMonth(month: string, moneyIn: number, moneyOut: number, loans = 0): CashFlowMonth {
  return { month, money_in_cents: moneyIn, money_out_cents: moneyOut, mortgages_loans_cents: loans, net_cents: moneyIn - moneyOut };
}

/** A cash flow as the server builds one: the totals are the sums of the months listed. */
export function aCashFlow(months: CashFlowMonth[], overrides: Partial<CashFlow> = {}): CashFlow {
  return {
    range: "6m", scope: "all", account_id: null, currency: "USD", bank_history_start: "2026-06-15", months,
    totals: {
      money_in_cents: months.reduce((sum, month) => sum + month.money_in_cents, 0),
      money_out_cents: months.reduce((sum, month) => sum + month.money_out_cents, 0),
      mortgages_loans_cents: months.reduce((sum, month) => sum + month.mortgages_loans_cents, 0),
      net_cents: months.reduce((sum, month) => sum + month.net_cents, 0),
    },
    ...overrides,
  };
}

/** `count` months ending 2026-12, in 100,000.00 in and 80,000.00 out, round fake numbers. */
export function monthsEndingDecember(count: number, moneyIn = 10_000_000, moneyOut = 8_000_000): CashFlowMonth[] {
  const lastMonthNumber = 2026 * 12 + 11;
  return Array.from({ length: count }, (_, index) => {
    const number = lastMonthNumber - (count - 1 - index);
    return aCashFlowMonth(`${Math.floor(number / 12)}-${String((number % 12) + 1).padStart(2, "0")}`, moneyIn + index * 100_000, moneyOut + index * 50_000, 1_000_000);
  });
}

export function anExpenses(months: Array<{ month: string; total_cents: number }>, overrides: Partial<MonthlyExpenses> = {}): MonthlyExpenses {
  const total = months.reduce((sum, month) => sum + month.total_cents, 0);
  return {
    range: "6m", scope: "all", currency: "USD", bank_history_start: "2026-06-15", months, total_cents: total,
    average_cents: Math.round(total / Math.max(months.length, 1)),
    categories: [
      { label: "Test Heading 1", total_cents: Math.round(total * 0.6), average_cents: Math.round((total * 0.6) / Math.max(months.length, 1)), share_percent: 60 },
      { label: "Test Heading 2", total_cents: Math.round(total * 0.4), average_cents: Math.round((total * 0.4) / Math.max(months.length, 1)), share_percent: 40 },
    ],
    ...overrides,
  };
}

export function aDetail(label: string, range: MonthlyExpenseRange, paymentCount = 3, overrides: Partial<MonthlyExpenseCategoryDetail> = {}): MonthlyExpenseCategoryDetail {
  const transactions = Array.from({ length: paymentCount }, (_, index) => ({
    id: `t${index + 1}`, date: `2026-12-${String(28 - index).padStart(2, "0")}`, payee: `Test Payee ${(index % 7) + 1}`,
    description: index === 0 ? "Test memo" : null, account_name: "Test Account 1", account_institution: "Test Bank", account_mask: "1234", amount_cents: 10_000 + index * 100,
  }));
  const payees = Array.from(new Set(transactions.map((transaction) => transaction.payee))).map((payee) => {
    const own = transactions.filter((transaction) => transaction.payee === payee);
    return { payee, total_cents: own.reduce((sum, transaction) => sum + transaction.amount_cents, 0), transaction_count: own.length };
  });
  return { range, scope: "all", label, currency: "USD", total_cents: transactions.reduce((sum, transaction) => sum + transaction.amount_cents, 0), payees, transactions, ...overrides };
}

/** Answers the workspace list, the account list, cash flow, monthly expenses and one heading's payments, like the server does. */
export function startMoneyViewsServer(setup: Partial<Pick<MoneyViewsServer, "cashFlow" | "expenses" | "details" | "accounts">> = {}): MoneyViewsServer {
  const held = new Map<string, Array<() => void>>();
  const holding = new Set<string>();
  const server: MoneyViewsServer = {
    cashFlow: { "6m": aCashFlow(monthsEndingDecember(6)), "12m": aCashFlow(monthsEndingDecember(12), { range: "12m" }), ytd: aCashFlow(monthsEndingDecember(12, 9_000_000, 7_000_000), { range: "ytd" }), ...setup.cashFlow },
    expenses: {
      "6m": anExpenses(monthsEndingDecember(6).map((month) => ({ month: month.month, total_cents: 6_000_000 }))),
      "3m": anExpenses(monthsEndingDecember(3).map((month) => ({ month: month.month, total_cents: 4_000_000 })), { range: "3m" }),
      "12m": anExpenses(monthsEndingDecember(12).map((month) => ({ month: month.month, total_cents: 5_000_000 })), { range: "12m" }),
      ...setup.expenses,
    },
    details: { ...setup.details },
    accounts: setup.accounts ?? [],
    failCashFlowWith: null, failExpensesWith: null, failDetailWith: null, failAccountsWith: null,
    requests: [], params: { cashFlow: [], expenses: [], detail: [] },
    hold: (key) => void holding.add(key),
    release: (key) => {
      holding.delete(key);
      held.get(key)?.forEach((answer) => answer());
      held.delete(key);
    },
  };
  api.defaults.adapter = ((config: InternalAxiosRequestConfig) => {
    const respond = (data: unknown, status = 200) => {
      const response = { data: JSON.parse(JSON.stringify(data)), status, statusText: "", headers: {}, config } as AxiosResponse;
      if (status < 400) return Promise.resolve(response);
      return Promise.reject(Object.assign(new Error(String(status)), { config, response, isAxiosError: true }));
    };
    const answerWhenFree = (key: string, answer: () => Promise<AxiosResponse>) => {
      if (!holding.has(key)) return answer();
      return new Promise<AxiosResponse>((resolve, reject) => {
        held.set(key, [...(held.get(key) ?? []), () => answer().then(resolve, reject)]);
      });
    };
    const params = (config.params ?? {}) as Record<string, string>;
    server.requests.push(`${(config.method ?? "get").toUpperCase()} ${config.url}`);
    if (config.url === "/organizations") return respond([{ id: "w1", name: "Mine", org_role: "owner", is_demo: false }]);
    if (config.url === "/financial-accounts") {
      return server.failAccountsWith ? respond({ detail: "nope" }, server.failAccountsWith) : respond({ items: server.accounts, totals: [] });
    }
    if (config.url === "/cash-flow") {
      server.params.cashFlow.push(params);
      const range = params.range as CashFlowRange;
      return answerWhenFree(`cash-flow:${range}`, () =>
        server.failCashFlowWith ? respond({ detail: "nope" }, server.failCashFlowWith) : respond({ ...server.cashFlow[range], scope: params.scope as CashFlowScope }),
      );
    }
    if (config.url === "/monthly-expenses") {
      server.params.expenses.push(params);
      const range = params.range as MonthlyExpenseRange;
      return answerWhenFree(`expenses:${range}`, () =>
        server.failExpensesWith ? respond({ detail: "nope" }, server.failExpensesWith) : respond(server.expenses[range]),
      );
    }
    if (config.url === "/monthly-expenses/category") {
      server.params.detail.push(params);
      return answerWhenFree(`detail:${params.range}:${params.category}`, () =>
        server.failDetailWith ? respond({ detail: "nope" }, server.failDetailWith) : respond(server.details[`${params.range}:${params.category}`] ?? aDetail(params.category, params.range as MonthlyExpenseRange)),
      );
    }
    return respond({ detail: "not found" }, 404);
  }) as AxiosAdapter;
  return server;
}

export { anAccount };
