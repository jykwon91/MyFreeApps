import { LOAN_PAYEE_LABELS as L } from "@mybookkeeper/api-client/constants/loanPayeeLabels";
import { LoadingButton } from "@platform/mobile";
import type { LoanPayeeUntaggedProps } from "../../types/LoanPayeeUntaggedProps";
import TransactionFact from "./TransactionFact";

/** The payee isn't counted yet; offers to count it as a mortgage or a loan. */
export default function LoanPayeeUntagged({ payee, actions }: LoanPayeeUntaggedProps) {
  return (
    <>
      <TransactionFact label={L.heading} value={L.help(payee)} />
      <LoadingButton
        disabled={actions.isBusy}
        isLoading={actions.pendingKind === "mortgage"}
        loadingText={L.tagPending}
        onPress={() => void actions.tag("mortgage")}
        variant="secondary"
      >
        {L.tagMortgage}
      </LoadingButton>
      <LoadingButton
        disabled={actions.isBusy}
        isLoading={actions.pendingKind === "loan"}
        loadingText={L.tagPending}
        onPress={() => void actions.tag("loan")}
        variant="secondary"
      >
        {L.tagLoan}
      </LoadingButton>
    </>
  );
}
