import type { FinancialAccount } from "@mybookkeeper/api-client/types/financial-account/financial-account";
import type { PlaidItem } from "@mybookkeeper/api-client/types/plaid/plaid-item";
import api from "@platform/core/lib/api";
import type { AxiosAdapter, AxiosRequestConfig, AxiosResponse } from "axios";

type Role = "owner" | "admin" | "user" | "viewer";

interface FailWith {
  status: number;
  detail: unknown;
}

export interface PlaidServer {
  role: Role;
  accounts: FinancialAccount[];
  items: PlaidItem[];
  /** Every request but the workspace list, in order. */
  requests: AxiosRequestConfig[];
  /** The next Link token request fails like this. */
  failNextLinkToken: FailWith | null;
  /** The next POST /plaid/items fails like this. */
  failNextConnect: FailWith | null;
  /** POST /plaid/items/{id}/reconnected fails like this. */
  failReconnected: FailWith | null;
  linkTokensMade: number;
  /** How often the workspace list, which carries the role, was answered. */
  workspacesAnswered: number;
}

/** A bank connection as `GET /plaid/items` returns it. */
export function aPlaidItem(overrides: Partial<PlaidItem> = {}): PlaidItem {
  return {
    id: "p1",
    institution_name: "Test Bank",
    status: "active",
    error_code: null,
    last_synced_at: null,
    investments_status: null,
    holdings_synced_at: null,
    account_count: 2,
    created_at: "2026-12-01T00:00:00Z",
    ...overrides,
  };
}

function bodyOf(config: AxiosRequestConfig): unknown {
  return typeof config.data === "string" ? JSON.parse(config.data) : config.data;
}

/** Answers the workspace list, the accounts, the bank connections and Plaid's routes like the server does. */
export function startPlaidServer(initial: Partial<Pick<PlaidServer, "role" | "accounts" | "items">> = {}): PlaidServer {
  const server: PlaidServer = {
    role: "owner",
    accounts: [],
    items: [],
    requests: [],
    failNextLinkToken: null,
    failNextConnect: null,
    failReconnected: null,
    linkTokensMade: 0,
    workspacesAnswered: 0,
    ...initial,
  };
  api.defaults.adapter = ((config) => {
    const respond = (data: unknown, status = 200) => {
      const response = { data: data === undefined ? undefined : JSON.parse(JSON.stringify(data)), status, statusText: "", headers: {}, config } as AxiosResponse;
      if (status < 400) return Promise.resolve(response);
      return Promise.reject(Object.assign(new Error(String(status)), { config, response, isAxiosError: true }));
    };
    const fail = (failure: FailWith) => respond({ detail: failure.detail }, failure.status);
    if (config.url === "/organizations") {
      server.workspacesAnswered += 1;
      return respond([{ id: "w1", name: "Mine", org_role: server.role, is_demo: false }]);
    }
    server.requests.push(config);
    const method = (config.method ?? "get").toLowerCase();
    if (config.url === "/financial-accounts") return respond({ items: server.accounts, totals: [] });
    if (config.url === "/plaid/items" && method === "get") return respond(server.items);
    if (config.url === "/plaid/link-token") {
      const failure = server.failNextLinkToken;
      if (failure) {
        server.failNextLinkToken = null;
        return fail(failure);
      }
      server.linkTokensMade += 1;
      return respond({ link_token: `link-sandbox-${server.linkTokensMade}`, expiration: "2026-12-26T12:00:00Z" });
    }
    if (config.url === "/plaid/items" && method === "post") {
      const failure = server.failNextConnect;
      if (failure) {
        server.failNextConnect = null;
        return fail(failure);
      }
      const body = bodyOf(config) as { institution_name: string | null; accounts: unknown[] };
      const item = aPlaidItem({ id: "p-new", institution_name: body.institution_name, account_count: body.accounts.length });
      server.items = [...server.items, item];
      return respond(item, 201);
    }
    const reconnected = /^\/plaid\/items\/([^/]+)\/reconnected$/.exec(config.url ?? "");
    if (reconnected && method === "post") {
      if (server.failReconnected) return fail(server.failReconnected);
      const item = server.items.find((candidate) => candidate.id === reconnected[1]);
      if (!item) return respond({ detail: "Bank connection not found" }, 404);
      const active = { ...item, status: "active" as const, error_code: null };
      server.items = server.items.map((candidate) => (candidate.id === item.id ? active : candidate));
      return respond(active);
    }
    return respond({ detail: "Not found" }, 404);
  }) as AxiosAdapter;
  return server;
}

export function requestsTo(server: PlaidServer, url: string, method = "get"): AxiosRequestConfig[] {
  return server.requests.filter((config) => config.url === url && (config.method ?? "get").toLowerCase() === method);
}

export function bodyOfRequest(config: AxiosRequestConfig): unknown {
  return bodyOf(config);
}
