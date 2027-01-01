import type { FinancialAccount } from "@mybookkeeper/api-client/types/financial-account/financial-account";
import type { Holding } from "@mybookkeeper/api-client/types/investments/holding";
import type { HoldingList } from "@mybookkeeper/api-client/types/investments/holding-list";
import api from "@platform/core/lib/api";
import type { AxiosAdapter, AxiosResponse, InternalAxiosRequestConfig } from "axios";
import { failedBody } from "./failedBody";
import { anAccount } from "./financialAccountsServer";

export interface HoldingWrite {
  method: string;
  url: string;
  body: unknown;
}

export interface InvestmentsServer {
  /** Every account the workspace has, investment or not. */
  accounts: FinancialAccount[];
  /** Answers for `GET /holdings`, by account id (or "all"); one with none gets the default figures narrowed to that account. */
  answers: Record<string, HoldingList>;
  /** Fails the accounts list with this status. */
  failAccountsWith: number | null;
  /** Fails reads of the holdings with this status. */
  failWith: number | null;
  /** My role in the workspace; a viewer is shown no way to change a holding. */
  role: "owner" | "viewer";
  roleAnswers: number;
  /** Fails writes with this status; "lost" answers none, as a dropped connection does. */
  failWritesWith: number | "lost" | null;
  /** The account asked for by every read of the holdings, in order ("all" for none). */
  scopes: string[];
  /** Every write that went through. */
  writes: HoldingWrite[];
  /** Every write attempted, answered or not. */
  attempts: number;
  hold: (scope: string) => void;
  release: (scope: string) => void;
  holdRole: () => void;
  releaseRole: () => void;
  holdWrites: () => void;
  releaseWrites: () => void;
}

export const TEST_ACCOUNT_1 = anAccount({ id: "a1", name: "Test Account 1", account_type: "brokerage", mask: null, plaid_item_id: null });
export const TEST_ACCOUNT_2 = anAccount({ id: "a2", name: "Test Account 2", account_type: "retirement", mask: "1234", plaid_item_id: "p1" });
const CHECKING = anAccount({ id: "a3", name: "Test Checking", account_type: "checking" });
const CLOSED = anAccount({ id: "a4", name: "Test Closed Account", account_type: "brokerage", closed_on: "2026-01-01" });

export function aHolding(n: number, overrides: Partial<Holding>): Holding {
  return {
    id: `h${n}`, financial_account_id: "a1", account_name: "Test Account 1", is_manual: true, security_id: `s${n}`,
    ticker_symbol: `TEST${n}`, name: `Test Holding ${n}`, security_type: "equity", quantity: "1.0000000000", price: "10.00000000",
    price_as_of: "2026-12-18", is_price_stale: false, value_cents: 1_000, cost_basis_cents: null, gain_loss_cents: null,
    gain_loss_percent: null, currency: "USD", ...overrides,
  };
}

/** Four holdings at round fake numbers: 1 up, 2 down, 3 with no ticker, an old price and no cost basis, 4 synced with no shares, price or value. */
export function aHoldingList(overrides: Partial<HoldingList> = {}): HoldingList {
  return {
    financial_account_id: null,
    currency: "USD",
    holdings: [
      aHolding(1, { security_type: "etf", quantity: "10.5000000000", price: "250.00000000", value_cents: 262_500, cost_basis_cents: 210_000, gain_loss_cents: 52_500, gain_loss_percent: 25 }),
      aHolding(2, { quantity: "4.0000000000", price: "100.00000000", value_cents: 40_000, cost_basis_cents: 50_000, gain_loss_cents: -10_000, gain_loss_percent: -20 }),
      aHolding(3, { ticker_symbol: null, security_type: "mutual_fund", quantity: "2.5000000000", price: "20.00000000", price_as_of: "2026-11-01", is_price_stale: true, value_cents: 5_000 }),
      aHolding(4, { financial_account_id: "a2", account_name: "Test Account 2", is_manual: false, quantity: null, price: null, price_as_of: null, value_cents: null }),
    ],
    totals: { value_cents: 307_500, known_value_cents: 307_500, unpriced_count: 1, cost_basis_cents: 260_000, gain_loss_cents: 42_500, gain_loss_percent: 16.32 },
    allocation: [
      { security_type: "etf", value_cents: 262_500, percent: 85.37 },
      { security_type: "equity", value_cents: 40_000, percent: 13.01 },
      { security_type: "mutual_fund", value_cents: 5_000, percent: 1.63 },
    ],
    ...overrides,
  };
}

export function startInvestmentsServer(setup: Record<string, HoldingList> = {}, accounts: FinancialAccount[] = [TEST_ACCOUNT_1, TEST_ACCOUNT_2, CHECKING, CLOSED]): InvestmentsServer {
  const held = new Map<string, Array<() => void>>();
  const holding = new Set<string>();
  const writeWaiting: Array<() => void> = [];
  const roleWaiting: Array<() => void> = [];
  let isHoldingRole = false;
  let isHoldingWrites = false;
  const server: InvestmentsServer = {
    accounts, answers: { ...setup }, failAccountsWith: null, failWith: null, role: "owner", roleAnswers: 0, failWritesWith: null,
    scopes: [], writes: [], attempts: 0,
    hold: (scope) => void holding.add(scope),
    release: (scope) => {
      holding.delete(scope);
      held.get(scope)?.forEach((answer) => answer());
      held.delete(scope);
    },
    holdRole: () => {
      isHoldingRole = true;
    },
    releaseRole: () => {
      isHoldingRole = false;
      roleWaiting.splice(0).forEach((answer) => answer());
    },
    holdWrites: () => {
      isHoldingWrites = true;
    },
    releaseWrites: () => {
      isHoldingWrites = false;
      writeWaiting.splice(0).forEach((answer) => answer());
    },
  };
  api.defaults.adapter = ((config: InternalAxiosRequestConfig) => {
    const respond = (data: unknown, status = 200) => {
      const response = { data: JSON.parse(JSON.stringify(data ?? null)), status, statusText: "", headers: {}, config } as AxiosResponse;
      if (status < 400) return Promise.resolve(response);
      return Promise.reject(Object.assign(new Error(String(status)), { config, response, isAxiosError: true }));
    };
    const url = config.url ?? "";
    const method = config.method?.toLowerCase() ?? "get";
    if (url === "/organizations") {
      server.roleAnswers += 1;
      const answerRole = () => respond([{ id: "w1", name: "Mine", org_role: server.role, is_demo: false }]);
      return isHoldingRole ? new Promise<AxiosResponse>((resolve) => roleWaiting.push(() => void answerRole().then(resolve))) : answerRole();
    }
    if (url === "/financial-accounts") {
      if (server.failAccountsWith) return respond(failedBody(server.failAccountsWith), server.failAccountsWith);
      return respond({ items: server.accounts, totals: [] });
    }
    if (url.startsWith("/holdings") && method !== "get") {
      const answer = () => {
        server.attempts += 1;
        if (server.failWritesWith === "lost") return Promise.reject(Object.assign(new Error("Network Error"), { config, isAxiosError: true }));
        if (server.failWritesWith) return respond(failedBody(server.failWritesWith), server.failWritesWith);
        const body: unknown = config.data ? JSON.parse(String(config.data)) : null;
        server.writes.push({ method, url, body });
        if (method === "delete") return respond(null, 204);
        return respond({ ...aHolding(9, {}), ...(body as object), id: url.split("/")[2] ?? "h9" }, method === "post" ? 201 : 200);
      };
      return isHoldingWrites ? new Promise<AxiosResponse>((resolve, reject) => writeWaiting.push(() => answer().then(resolve, reject))) : answer();
    }
    if (url !== "/holdings") return respond({ detail: "not found" }, 404);
    const scope = String((config.params as { financial_account_id?: string } | undefined)?.financial_account_id ?? "all");
    server.scopes.push(scope);
    const answer = () => {
      if (server.failWith) return respond(failedBody(server.failWith), server.failWith);
      const base = server.answers[scope] ?? aHoldingList();
      const narrowed = scope === "all" ? base.holdings : base.holdings.filter((each) => each.financial_account_id === scope);
      return respond({ ...base, financial_account_id: scope === "all" ? null : scope, holdings: narrowed });
    };
    if (!holding.has(scope)) return answer();
    return new Promise<AxiosResponse>((resolve, reject) => {
      held.set(scope, [...(held.get(scope) ?? []), () => answer().then(resolve, reject)]);
    });
  }) as AxiosAdapter;
  return server;
}
