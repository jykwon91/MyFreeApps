import type { LoanPayeeKind } from "@mybookkeeper/api-client/types/loan-payee/loan-payee-kind";
import type { LoanPayeeActions } from "./LoanPayeeActions";

export interface LoanPayeeUntaggedProps {
  payee: string;
  actions: LoanPayeeActions;
}

export interface LoanPayeeTaggedProps extends LoanPayeeUntaggedProps {
  kind: LoanPayeeKind;
}
