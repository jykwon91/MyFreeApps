import api from "@platform/core/lib/api";
import type { AxiosAdapter } from "axios";
import { type ClassificationRulesServer, startClassificationRulesServer } from "./classificationRulesServer";
import { type FakeTransactionServer, startTransactionServer } from "./transactionsServer";
import type { Transaction } from "@mybookkeeper/api-client/types/transaction/transaction";

/** The transaction fake, with the classification-rule routes answered by the rules fake: the form saves a row, then a rule. */
export function serveRulesBesideTransactions(
  transactions: Transaction[],
  rulesOptions: Parameters<typeof startClassificationRulesServer>[0] = {},
): { transactions: FakeTransactionServer; rules: ClassificationRulesServer } {
  const rules = startClassificationRulesServer(rulesOptions);
  const rulesAdapter = api.defaults.adapter as AxiosAdapter;
  const transactionServer = startTransactionServer(transactions);
  const transactionAdapter = api.defaults.adapter as AxiosAdapter;
  api.defaults.adapter = ((config) =>
    (config.url ?? "").startsWith("/classification-rules") ? rulesAdapter(config) : transactionAdapter(config)) as AxiosAdapter;
  return { transactions: transactionServer, rules };
}
