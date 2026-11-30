import { LOAN_PAYEE_LABELS as L } from "@mybookkeeper/api-client/constants/loanPayeeLabels";
import { useTagLoanPayeeMutation, useUntagLoanPayeeMutation } from "@mybookkeeper/api-client/store/loanPayeeApi";
import type { LoanPayeeKind } from "@mybookkeeper/api-client/types/loan-payee/loan-payee-kind";
import { useToast } from "@platform/mobile";
import { useState } from "react";
import { LOAN_PAYEE_TAG_FAILURE, LOAN_PAYEE_UNTAG_FAILURE } from "../../constants/loanPayee";
import { runWrite } from "../../lib/runWrite";
import { useWrite } from "../../lib/useWrite";
import type { LoanPayeeActions } from "../../types/LoanPayeeActions";

/** Counts one transaction's payee as a mortgage or a loan, or takes that back, and says how it went. */
export function useLoanPayeeActions(transactionId: string): LoanPayeeActions {
  const { showToast } = useToast();
  const [tagMutation] = useTagLoanPayeeMutation();
  const [untagMutation] = useUntagLoanPayeeMutation();
  const tagWrite = useWrite();
  const untagWrite = useWrite();
  const [pendingKind, setPendingKind] = useState<LoanPayeeKind | null>(null);

  async function tag(kind: LoanPayeeKind): Promise<boolean> {
    if (tagWrite.isBusy || untagWrite.isBusy) return false;
    setPendingKind(kind);
    try {
      return await runWrite(
        tagWrite,
        showToast,
        LOAN_PAYEE_TAG_FAILURE,
        async () => {
          const result = await tagMutation({ transactionId, kind }).unwrap();
          showToast(L.taggedToast(result.payee));
        },
        { showServerReason: true },
      );
    } finally {
      setPendingKind(null);
    }
  }

  async function untag(): Promise<boolean> {
    if (tagWrite.isBusy || untagWrite.isBusy) return false;
    return runWrite(
      untagWrite,
      showToast,
      LOAN_PAYEE_UNTAG_FAILURE,
      async () => {
        const result = await untagMutation(transactionId).unwrap();
        showToast(L.untaggedToast(result.payee));
      },
      { showServerReason: true },
    );
  }

  return { tag, untag, pendingKind, isUntagging: untagWrite.isBusy, isBusy: tagWrite.isBusy || untagWrite.isBusy };
}
