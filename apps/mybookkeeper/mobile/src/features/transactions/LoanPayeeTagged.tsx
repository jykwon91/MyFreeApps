import { LOAN_PAYEE_LABELS as L } from "@mybookkeeper/api-client/constants/loanPayeeLabels";
import { LoadingButton } from "@platform/mobile";
import type { LoanPayeeTaggedProps } from "../../types/LoanPayeeSectionProps";
import TransactionFact from "./TransactionFact";

/** The payee already counts as a mortgage or a loan; offers to take that back. */
export default function LoanPayeeTagged({ payee, kind, actions }: LoanPayeeTaggedProps) {
  return (
    <>
      <TransactionFact label={L.heading} value={L.tagged(payee, kind)} />
      <LoadingButton disabled={actions.isBusy} isLoading={actions.isUntagging} loadingText={L.untagPending} onPress={() => void actions.untag()} variant="secondary">
        {L.untag}
      </LoadingButton>
    </>
  );
}
