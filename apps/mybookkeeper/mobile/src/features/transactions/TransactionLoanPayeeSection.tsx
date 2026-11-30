import { LOAN_PAYEE_LABELS as L } from "@mybookkeeper/api-client/constants/loanPayeeLabels";
import { useGetLoanPayeeQuery } from "@mybookkeeper/api-client/store/loanPayeeApi";
import { canTagLoanPayee } from "@mybookkeeper/api-client/utils/canTagLoanPayee";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import type { TransactionLoanPayeeSectionProps } from "../../types/TransactionLoanPayeeSectionProps";
import LoanPayeeSkeleton from "./LoanPayeeSkeleton";
import LoanPayeeTagged from "./LoanPayeeTagged";
import LoanPayeeUntagged from "./LoanPayeeUntagged";
import { useLoanPayeeActions } from "./useLoanPayeeActions";

/** On a transaction: count every payment to this payee as a mortgage or a loan, or take that back. Writers only. */
export default function TransactionLoanPayeeSection({ transaction, canWrite }: TransactionLoanPayeeSectionProps) {
  const { colors, fontSize } = useTheme();
  const eligible = canTagLoanPayee(transaction, canWrite);
  // currentData, never data: moving to the next transaction must not show the last one's payee.
  const { currentData, isError } = useGetLoanPayeeQuery(transaction.id, { skip: !eligible });
  const actions = useLoanPayeeActions(transaction.id);

  if (!eligible) return null;

  if (!currentData && isError) {
    return (
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }} testID="loan-payee-error">
        {L.loadFailed}
      </Text>
    );
  }

  if (!currentData) return <LoanPayeeSkeleton />;

  if (!currentData.can_tag) return null;
  if (currentData.kind !== null) return <LoanPayeeTagged actions={actions} kind={currentData.kind} payee={currentData.payee} />;
  return <LoanPayeeUntagged actions={actions} payee={currentData.payee} />;
}
