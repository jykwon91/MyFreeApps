import type { LoanPayeeKind } from "@mybookkeeper/api-client/types/loan-payee/loan-payee-kind";
import type { LoanPayeeUntaggedProps } from "./LoanPayeeUntaggedProps";

export interface LoanPayeeTaggedProps extends LoanPayeeUntaggedProps {
  kind: LoanPayeeKind;
}
