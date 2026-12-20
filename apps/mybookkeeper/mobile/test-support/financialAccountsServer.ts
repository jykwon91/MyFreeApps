import type { FinancialAccount } from "@mybookkeeper/api-client/types/financial-account/financial-account";
import type { FinancialAccountListResponse } from "@mybookkeeper/api-client/types/financial-account/financial-account-list-response";
import api from "@platform/core/lib/api";
import type { AxiosAdapter, AxiosRequestConfig, AxiosResponse } from "axios";

export interface FinancialAccountsServer {
  list: FinancialAccountListResponse;
  requests: AxiosRequestConfig[];
  /** Every read of the accounts fails with this status. */
  failReadsWith: number | null;
}

/** A row as `GET /financial-accounts` returns it. */
export function anAccount(overrides: Partial<FinancialAccount> = {}): FinancialAccount {
  return {
    id: "a1",
    organization_id: "o1",
    user_id: "u1",
    name: "Everyday Checking",
    institution_name: "Chase",
    account_type: "checking",
    classification: "asset",
    mask: "4821",
    currency: "USD",
    current_balance_cents: 123456,
    balance_as_of: "2026-12-18",
    closed_on: null,
    mortgage_id: null,
    default_transaction_scope: "personal",
    plaid_item_id: null,
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
    ...overrides,
  };
}

/** Answers the workspace list and the accounts list like the server does, and remembers what it was asked. */
export function startFinancialAccountsServer(list: FinancialAccountListResponse): FinancialAccountsServer {
  const server: FinancialAccountsServer = { list, requests: [], failReadsWith: null };
  api.defaults.adapter = ((config) => {
    const respond = (data: unknown, status = 200) => {
      const response = { data: JSON.parse(JSON.stringify(data)), status, statusText: "", headers: {}, config } as AxiosResponse;
      if (status < 400) return Promise.resolve(response);
      return Promise.reject(Object.assign(new Error(String(status)), { config, response, isAxiosError: true }));
    };
    if (config.url === "/organizations") return respond([{ id: "w1", name: "Mine", org_role: "owner", is_demo: false }]);
    server.requests.push(config);
    if (server.failReadsWith) return respond({ detail: "nope" }, server.failReadsWith);
    return respond(server.list);
  }) as AxiosAdapter;
  return server;
}
