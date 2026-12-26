import type { NetWorth } from "@mybookkeeper/api-client/types/net-worth/net-worth";
import type { NetWorthHistory } from "@mybookkeeper/api-client/types/net-worth/net-worth-history";
import type { NetWorthHistoryPoint } from "@mybookkeeper/api-client/types/net-worth/net-worth-history-point";
import type { NetWorthLine } from "@mybookkeeper/api-client/types/net-worth/net-worth-line";
import type { NetWorthRange } from "@mybookkeeper/api-client/types/net-worth/net-worth-range";
import api from "@platform/core/lib/api";
import type { AxiosAdapter, AxiosResponse, InternalAxiosRequestConfig } from "axios";

export interface NetWorthServer {
  /** The role the workspace list gives the person. */
  role: "owner" | "viewer";
  netWorth: NetWorth;
  history: Partial<Record<NetWorthRange, NetWorthHistory>>;
  /** Every read of that part fails with this status. */
  failNetWorthWith: number | null;
  failHistoryWith: number | null;
  failValueWritesWith: number | null;
  /** Every request made, as "METHOD url" plus the range for history. */
  requests: string[];
  /** The bodies of the property-value writes, in order. */
  valueWrites: Array<{ propertyId: string; estimated_value_cents: number | null }>;
  /** History for these ranges stays unanswered until `release` is called. */
  /** The workspace list (which carries the role) stays unanswered until `releaseRole`. */
  holdRole: () => void;
  releaseRole: () => void;
  holdHistory: (range: NetWorthRange) => void;
  release: (range: NetWorthRange) => void;
}

/** A line as `GET /net-worth` returns it: a current account balance unless overridden. */
export function aLine(overrides: Partial<NetWorthLine> = {}): NetWorthLine {
  return {
    source: "account", id: "a1", name: "Test Account 1", detail: "Test Bank", amount_cents: 1_000_000, currency: "USD",
    as_of: "2026-12-18", is_stale: false, in_total: true, ...overrides,
  };
}

/** Cash, a property and a loan: the totals are the server's own, round fake numbers. */
export function aNetWorth(overrides: Partial<NetWorth> = {}): NetWorth {
  return {
    currency: "USD", as_of: "2026-12-20", assets_cents: 30_000_000, liabilities_cents: 12_000_000, net_cents: 18_000_000,
    groups: [
      { key: "cash", classification: "asset", total_cents: 1_000_000, lines: [aLine()] },
      { key: "property", classification: "asset", total_cents: 29_000_000, lines: [aLine({ source: "property", id: "p1", name: "Test Property 1", detail: "1 Test Street", amount_cents: 29_000_000 })] },
      { key: "loans", classification: "liability", total_cents: 12_000_000, lines: [aLine({ source: "mortgage", id: "m1", name: "Test Mortgage 1", detail: "Test Property 1", amount_cents: 12_000_000 })] },
    ],
    ...overrides,
  };
}

/** One point a day ending 2026-12-20, `count` of them, net climbing 1,000.00 a day from 100,000.00. */
export function historyPoints(count: number, endDay = "2026-12-20"): NetWorthHistoryPoint[] {
  const [year, month, day] = endDay.split("-").map(Number);
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(Date.UTC(year, month - 1, day - (count - 1 - index)));
    const net = 10_000_000 + index * 100_000;
    return { day: date.toISOString().slice(0, 10), assets_cents: net + 5_000_000, liabilities_cents: 5_000_000, net_cents: net };
  });
}

export function aHistory(range: NetWorthRange, points: NetWorthHistoryPoint[] = historyPoints(5)): NetWorthHistory {
  return { range, currency: "USD", points };
}

/** Answers the workspace list, net worth, its history per range and the property-value write, like the server does. */
export function startNetWorthServer(netWorth: NetWorth = aNetWorth(), history: Partial<Record<NetWorthRange, NetWorthHistory>> = {}): NetWorthServer {
  const held = new Map<NetWorthRange, Array<() => void>>();
  const holding = new Set<NetWorthRange>();
  const roleWaiting: Array<() => void> = [];
  let isHoldingRole = false;
  const server: NetWorthServer = {
    role: "owner",
    netWorth,
    history: { "3m": aHistory("3m"), "1m": aHistory("1m", historyPoints(3)), "1y": aHistory("1y", historyPoints(40)), all: aHistory("all", historyPoints(2)), ...history },
    failNetWorthWith: null, failHistoryWith: null, failValueWritesWith: null,
    requests: [], valueWrites: [],
    holdRole: () => {
      isHoldingRole = true;
    },
    releaseRole: () => {
      isHoldingRole = false;
      roleWaiting.splice(0).forEach((answer) => answer());
    },
    holdHistory: (range) => void holding.add(range),
    release: (range) => {
      holding.delete(range);
      held.get(range)?.forEach((answer) => answer());
      held.delete(range);
    },
  };
  api.defaults.adapter = ((config: InternalAxiosRequestConfig) => {
    const respond = (data: unknown, status = 200) => {
      const response = { data: JSON.parse(JSON.stringify(data)), status, statusText: "", headers: {}, config } as AxiosResponse;
      if (status < 400) return Promise.resolve(response);
      return Promise.reject(Object.assign(new Error(String(status)), { config, response, isAxiosError: true }));
    };
    const method = (config.method ?? "get").toUpperCase();
    if (config.url === "/organizations") {
      const answerRole = () => respond([{ id: "w1", name: "Mine", org_role: server.role, is_demo: false }]);
      return isHoldingRole ? new Promise<AxiosResponse>((resolve) => roleWaiting.push(() => void answerRole().then(resolve))) : answerRole();
    }
    if (config.url === "/net-worth") {
      server.requests.push(`${method} /net-worth`);
      return server.failNetWorthWith ? respond({ detail: "nope" }, server.failNetWorthWith) : respond(server.netWorth);
    }
    if (config.url === "/net-worth/history") {
      const range = (config.params as { range: NetWorthRange }).range;
      server.requests.push(`${method} /net-worth/history ${range}`);
      const answer = () => (server.failHistoryWith ? respond({ detail: "nope" }, server.failHistoryWith) : respond(server.history[range]));
      if (!holding.has(range)) return answer();
      return new Promise<AxiosResponse>((resolve, reject) => {
        held.set(range, [...(held.get(range) ?? []), () => answer().then(resolve, reject)]);
      });
    }
    const write = /^\/properties\/([^/]+)\/estimated-value$/.exec(config.url ?? "");
    if (write && method === "PUT") {
      server.requests.push(`PUT ${config.url}`);
      const body = typeof config.data === "string" ? (JSON.parse(config.data) as { estimated_value_cents: number | null }) : (config.data as { estimated_value_cents: number | null });
      if (server.failValueWritesWith) return respond({ detail: "Use dollars and cents, like 84.20." }, server.failValueWritesWith);
      server.valueWrites.push({ propertyId: write[1], estimated_value_cents: body.estimated_value_cents });
      return respond({ property_id: write[1], estimated_value_cents: body.estimated_value_cents, estimated_value_as_of: "2026-12-20" });
    }
    return respond({ detail: "not found" }, 404);
  }) as AxiosAdapter;
  return server;
}
