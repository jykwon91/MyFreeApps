import { answerAccountAndBankWrites } from "./plaidAccountWrites";
import type { FinancialAccount } from "@mybookkeeper/api-client/types/financial-account/financial-account";
import type { Mortgage } from "@mybookkeeper/api-client/types/mortgage/mortgage";
import type { PlaidItem } from "@mybookkeeper/api-client/types/plaid/plaid-item";
import type { PlaidSyncResult } from "@mybookkeeper/api-client/types/plaid/plaid-sync-result";
import api from "@platform/core/lib/api";
import { CanceledError, type AxiosAdapter, type AxiosRequestConfig, type AxiosResponse } from "axios";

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
  /** The next POST /plaid/items saves the bank, then its answer is lost on the way back. */
  loseNextConnectAnswer: boolean;
  /** The next POST /plaid/items saves the bank, then the app cancels the request (a sign-out or workspace switch). */
  cancelNextConnectAnswer: boolean;
  /** Public tokens the server has exchanged: like Plaid's, each works once. */
  spentPublicTokens: Set<string>;
  /** POST /plaid/items/{id}/reconnected fails like this. */
  failReconnected: FailWith | null;
  linkTokensMade: number;
  /** The next account write, Sync now or Disconnect fails like this. */
  failNextWrite: FailWith | null;
  /** What `POST /plaid/items/{id}/sync` answers. */
  syncResult: PlaidSyncResult;
  /** The mortgages `GET /mortgages` lists. */
  mortgages: Mortgage[];
  /** Ids of the accounts deleted and not yet restored. */
  deletedAccountIds: Set<string>;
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

const BEFORE_EXCHANGE: ReadonlySet<number> = new Set([403, 503]);
const PLAID_UNAVAILABLE = "The bank connection service didn't answer. Try again in a minute.";

function bodyOf(config: AxiosRequestConfig): unknown {
  return typeof config.data === "string" ? JSON.parse(config.data) : config.data;
}

/** Answers the workspace list, the accounts, the bank connections and Plaid's routes like the server does. */
export function startPlaidServer(initial: Partial<Pick<PlaidServer, "role" | "accounts" | "items" | "mortgages">> = {}): PlaidServer {
  const server: PlaidServer = {
    role: "owner",
    accounts: [],
    items: [],
    requests: [],
    failNextLinkToken: null,
    failNextConnect: null,
    loseNextConnectAnswer: false,
    cancelNextConnectAnswer: false,
    spentPublicTokens: new Set(),
    failReconnected: null,
    linkTokensMade: 0,
    failNextWrite: null,
    syncResult: { added: 0, modified: 0, removed: 0, matched_existing: 0, transfers_matched: 0, status: "active" },
    mortgages: [],
    deletedAccountIds: new Set(),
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
    const accountWrite = answerAccountAndBankWrites(server, config, method, respond, fail);
    if (accountWrite) return accountWrite;
    if (config.url === "/mortgages") return respond({ items: server.mortgages, total: server.mortgages.length, has_more: false });
    if (config.url === "/financial-accounts") return respond({ items: server.accounts.filter((account) => !server.deletedAccountIds.has(account.id)), totals: [] });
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
      const body = bodyOf(config) as { public_token: string; institution_name: string | null; accounts: unknown[] };
      const failure = server.failNextConnect;
      // Refused before the token is exchanged: a demo workspace, a viewer, no Plaid keys.
      if (failure && BEFORE_EXCHANGE.has(failure.status)) {
        server.failNextConnect = null;
        return fail(failure);
      }
      // The server exchanges the token first, so a second save with it fails at Plaid.
      if (server.spentPublicTokens.has(body.public_token)) return respond({ detail: PLAID_UNAVAILABLE }, 502);
      server.spentPublicTokens.add(body.public_token);
      if (failure) {
        server.failNextConnect = null;
        return fail(failure);
      }
      const item = aPlaidItem({ id: "p-new", institution_name: body.institution_name, account_count: body.accounts.length });
      server.items = [...server.items, item];
      if (server.loseNextConnectAnswer) {
        server.loseNextConnectAnswer = false;
        return Promise.reject(Object.assign(new Error("Network Error"), { config, code: "ERR_NETWORK", isAxiosError: true }));
      }
      if (server.cancelNextConnectAnswer) {
        server.cancelNextConnectAnswer = false;
        return Promise.reject(new CanceledError(undefined, undefined, config));
      }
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
