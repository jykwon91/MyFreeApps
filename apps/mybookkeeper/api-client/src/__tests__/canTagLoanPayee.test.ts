import { describe, expect, it } from "vitest";
import type { TransactionStatus } from "../types/transaction/TransactionStatus";
import type { TransactionType } from "../types/transaction/TransactionType";
import { canTagLoanPayee } from "../utils/canTagLoanPayee";

function txn(transaction_type: TransactionType, status: TransactionStatus) {
  return { transaction_type, status };
}

describe("canTagLoanPayee", () => {
  it("offers it to a writer on an approved expense", () => {
    expect(canTagLoanPayee(txn("expense", "approved"), true)).toBe(true);
  });

  it("never offers it to someone who can't write", () => {
    expect(canTagLoanPayee(txn("expense", "approved"), false)).toBe(false);
  });

  it("never offers it on money in", () => {
    expect(canTagLoanPayee(txn("income", "approved"), true)).toBe(false);
  });

  it.each<TransactionStatus>(["duplicate", "personal_transfer"])("never offers it on a %s", (status) => {
    expect(canTagLoanPayee(txn("expense", status), true)).toBe(false);
  });
});
