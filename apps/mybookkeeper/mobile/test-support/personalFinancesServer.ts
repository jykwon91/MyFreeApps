import type { PersonalFinances } from "@mybookkeeper/api-client/types/personal-finances/personal-finances";
import api from "@platform/core/lib/api";
import type { AxiosAdapter, AxiosResponse, InternalAxiosRequestConfig } from "axios";

export interface PersonalFinancesServer {
  /** Answers for `GET /personal-finances`, picked by "start:end" ("" for none). */
  answers: Record<string, PersonalFinances>;
  failWith: number | null;
  /** The params of every read, in order. */
  params: Array<Record<string, string>>;
  /** Reads with this key stay unanswered until `release`. */
  hold: (key: string) => void;
  release: (key: string) => void;
}

/** Twelve months of 2026 at round fake numbers: 10,000.00 in and 8,000.00 out a month, 1,000.00 of it on a loan. */
export function aPersonalFinances(overrides: Partial<PersonalFinances> = {}): PersonalFinances {
  const months = Array.from({ length: 12 }, (_, index) => ({
    month: `2026-${String(index + 1).padStart(2, "0")}`,
    income_cents: 1_000_000, expenses_cents: 800_000, mortgages_loans_cents: 100_000, net_cents: 200_000,
  }));
  return {
    currency: "USD", bank_history_start: "2025-03-08", start: "2026-01", end: "2026-12", years: [2026, 2025], months,
    totals: { income_cents: 12_000_000, expenses_cents: 9_600_000, mortgages_loans_cents: 1_200_000, net_cents: 2_400_000 },
    income_split: { salary_cents: 6_000_000, rental_cents: 4_000_000, rental_costs_cents: 1_000_000, rental_net_cents: 3_000_000, one_off_cents: 1_000_000, other_cents: 1_000_000 },
    by_category: [{ label: "Test Heading 1", cents: 6_000_000 }, { label: "Test Heading 2", cents: 3_600_000 }],
    one_offs: [{ transaction_id: "t1", date: "2026-06-12", payee: "Test Payee 1", amount_cents: 1_000_000 }],
    average: { months: 12, income_cents: 1_000_000, expenses_cents: 800_000, net_cents: 200_000, typical_income_cents: 916_667, typical_net_cents: 116_667 },
    ...overrides,
  };
}

export function startPersonalFinancesServer(setup: Record<string, PersonalFinances> = {}): PersonalFinancesServer {
  const held = new Map<string, Array<() => void>>();
  const holding = new Set<string>();
  const server: PersonalFinancesServer = {
    answers: { ":": aPersonalFinances({ start: null, end: null }), "2026-01:2026-12": aPersonalFinances(), ...setup },
    failWith: null, params: [],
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
    if (config.url === "/organizations") return respond([{ id: "w1", name: "Mine", org_role: "owner", is_demo: false }]);
    if (config.url !== "/personal-finances") return respond({ detail: "not found" }, 404);
    const params = (config.params ?? {}) as Record<string, string>;
    server.params.push(params);
    const key = `${params.start ?? ""}:${params.end ?? ""}`;
    const answer = () => (server.failWith ? respond({ detail: "nope" }, server.failWith) : respond(server.answers[key]));
    if (!holding.has(key)) return answer();
    return new Promise<AxiosResponse>((resolve, reject) => {
      held.set(key, [...(held.get(key) ?? []), () => answer().then(resolve, reject)]);
    });
  }) as AxiosAdapter;
  return server;
}
