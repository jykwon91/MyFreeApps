import type { FinancialAccount } from "@mybookkeeper/api-client/types/financial-account/financial-account";
import type { AxiosRequestConfig } from "axios";
import { anAccount } from "./financialAccountsServer";
import type { PlaidServer } from "./plaidServer";

type Answer = Promise<unknown>;
type Respond = (data: unknown, status?: number) => Answer;
type Fail = (failure: { status: number; detail: unknown }) => Answer;

const ACCOUNT = /^\/financial-accounts\/([^/]+)$/;
const RESTORE = /^\/financial-accounts\/([^/]+)\/restore$/;
const SYNC = /^\/plaid\/items\/([^/]+)\/sync$/;
const BANK = /^\/plaid\/items\/([^/]+)$/;

function bodyOf(config: AxiosRequestConfig): Record<string, unknown> {
  return (typeof config.data === "string" ? JSON.parse(config.data) : config.data) as Record<string, unknown>;
}

/**
 * Answers the account writes, "Sync now" and "Disconnect" like the server does, or undefined for any other
 * request. `server.failNextWrite` makes the next of them fail first.
 */
export function answerAccountAndBankWrites(server: PlaidServer, config: AxiosRequestConfig, method: string, respond: Respond, fail: Fail): Answer | undefined {
  const url = config.url ?? "";
  const isWrite =
    (method === "post" && (url === "/financial-accounts" || RESTORE.test(url) || SYNC.test(url))) ||
    (method === "patch" && ACCOUNT.test(url)) ||
    (method === "delete" && (ACCOUNT.test(url) || BANK.test(url)));
  if (!isWrite) return undefined;
  const failure = server.failNextWrite;
  if (failure) {
    server.failNextWrite = null;
    return fail(failure);
  }
  if (method === "post" && url === "/financial-accounts") {
    const account: FinancialAccount = anAccount({ id: "a-new", ...(bodyOf(config) as Partial<FinancialAccount>), closed_on: null });
    server.accounts = [...server.accounts, account];
    return respond(account, 201);
  }
  const restoring = RESTORE.exec(url);
  if (restoring) {
    server.deletedAccountIds.delete(restoring[1]);
    return respond(server.accounts.find((account) => account.id === restoring[1]));
  }
  if (SYNC.test(url)) return respond(server.syncResult);
  const account = ACCOUNT.exec(url);
  if (account && method === "patch") {
    const changed = server.accounts.map((candidate) => (candidate.id === account[1] ? { ...candidate, ...bodyOf(config) } : candidate));
    server.accounts = changed;
    return respond(changed.find((candidate) => candidate.id === account[1]));
  }
  if (account) {
    server.deletedAccountIds.add(account[1]);
    return respond(undefined, 204);
  }
  const bank = BANK.exec(url);
  if (bank) server.items = server.items.filter((item) => item.id !== bank[1]);
  return respond(undefined, 204);
}
