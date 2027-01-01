import type { BudgetLine } from "@mybookkeeper/api-client/types/budget/budget-line";
import type { BudgetMonth } from "@mybookkeeper/api-client/types/budget/budget-month";
import api from "@platform/core/lib/api";
import type { AxiosAdapter, AxiosResponse, InternalAxiosRequestConfig } from "axios";
import { failedBody } from "./failedBody";

export interface BudgetWrite {
  url: string;
  body: { effective_month: string; amount_cents: number | null };
}

export interface BudgetServer {
  /** Answers for `GET /budgets`, picked by month; a month with none gets the default figures, and every answer carries the month asked for. */
  answers: Record<string, BudgetMonth>;
  /** Fails reads with this status. */
  failWith: number | null;
  /** My role in the workspace; a viewer is shown no way to change a budget. */
  role: "owner" | "viewer";
  /** How many times the workspace list (which carries the role) has been answered. */
  roleAnswers: number;
  /** Fails writes with this status. */
  failWritesWith: number | null;
  /** The month asked for by every read, in order. */
  months: string[];
  writes: BudgetWrite[];
  /** Reads of this month stay unanswered until `release`. */
  hold: (month: string) => void;
  release: (month: string) => void;
  /** The workspace list (which carries the role) stays unanswered until `releaseRole`. */
  holdRole: () => void;
  releaseRole: () => void;
  /** Writes stay unanswered until `releaseWrites`. */
  holdWrites: () => void;
  releaseWrites: () => void;
}

const line = (n: number, overrides: Partial<BudgetLine>): BudgetLine => ({
  spending_category_id: `c${n}`, name: `Test Category ${n}`, is_archived: false, budget_cents: null, budget_effective_month: null,
  spent_cents: 0, refunded_cents: 0, remaining_cents: null, percent_used: null, is_over_budget: false, ...overrides,
});

/** One month at round fake numbers: 1 under budget with a refund, 2 over, 3 with no budget, 4 archived. */
export function aBudgetMonth(overrides: Partial<BudgetMonth> = {}): BudgetMonth {
  return {
    month: "2026-11", currency: "USD",
    lines: [
      line(1, { budget_cents: 40_000, budget_effective_month: "2026-01", spent_cents: 21_950, refunded_cents: 3_050, remaining_cents: 18_050, percent_used: 55 }),
      line(2, { budget_cents: 10_000, budget_effective_month: "2026-01", spent_cents: 12_000, remaining_cents: -2_000, percent_used: 120, is_over_budget: true }),
      line(3, { spent_cents: 1_200 }),
      line(4, { is_archived: true, spent_cents: 300 }),
    ],
    uncategorized_spent_cents: 5_000,
    totals: { budgeted_cents: 50_000, spent_cents: 40_450, remaining_cents: 9_550, percent_used: 81, is_over_budget: false },
    ...overrides,
  };
}

export function startBudgetServer(setup: Record<string, BudgetMonth> = {}): BudgetServer {
  const held = new Map<string, Array<() => void>>();
  const holding = new Set<string>();
  const writeWaiting: Array<() => void> = [];
  const roleWaiting: Array<() => void> = [];
  let isHoldingRole = false;
  let isHoldingWrites = false;
  const server: BudgetServer = {
    answers: { ...setup }, failWith: null, role: "owner", roleAnswers: 0, failWritesWith: null, months: [], writes: [],
    hold: (month) => void holding.add(month),
    release: (month) => {
      holding.delete(month);
      held.get(month)?.forEach((answer) => answer());
      held.delete(month);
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
      const response = { data: JSON.parse(JSON.stringify(data)), status, statusText: "", headers: {}, config } as AxiosResponse;
      if (status < 400) return Promise.resolve(response);
      return Promise.reject(Object.assign(new Error(String(status)), { config, response, isAxiosError: true }));
    };
    if (config.url === "/organizations") server.roleAnswers += 1;
    if (config.url === "/organizations") {
      const answerRole = () => respond([{ id: "w1", name: "Mine", org_role: server.role, is_demo: false }]);
      return isHoldingRole ? new Promise<AxiosResponse>((resolve) => roleWaiting.push(() => void answerRole().then(resolve))) : answerRole();
    }
    const categoryId = /^\/budgets\/(.+)$/.exec(config.url ?? "")?.[1];
    if (config.method?.toLowerCase() === "put" && categoryId) {
      const body = JSON.parse(String(config.data)) as BudgetWrite["body"];
      const answer = () => {
        if (server.failWritesWith) return respond(failedBody(server.failWritesWith), server.failWritesWith);
        server.writes.push({ url: config.url ?? "", body });
        return respond({ spending_category_id: categoryId, effective_month: body.effective_month, amount_cents: body.amount_cents });
      };
      return isHoldingWrites ? new Promise<AxiosResponse>((resolve, reject) => writeWaiting.push(() => answer().then(resolve, reject))) : answer();
    }
    if (config.url !== "/budgets") return respond({ detail: "not found" }, 404);
    const month = String((config.params as Record<string, string>).month);
    server.months.push(month);
    const answer = () => (server.failWith ? respond(failedBody(server.failWith), server.failWith) : respond({ ...(server.answers[month] ?? aBudgetMonth()), month }));
    if (!holding.has(month)) return answer();
    return new Promise<AxiosResponse>((resolve, reject) => {
      held.set(month, [...(held.get(month) ?? []), () => answer().then(resolve, reject)]);
    });
  }) as AxiosAdapter;
  return server;
}
