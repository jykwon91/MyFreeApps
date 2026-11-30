import { LOAN_PAYEE_LABELS as L } from "@mybookkeeper/api-client/constants/loanPayeeLabels";
import { useGetLoanPayeeQuery } from "@mybookkeeper/api-client/store/loanPayeeApi";
import type { Transaction } from "@mybookkeeper/api-client/types/transaction/transaction";
import { canTagLoanPayee } from "@mybookkeeper/api-client/utils/canTagLoanPayee";
import { LoadingRegion, Skeleton, useTheme } from "@platform/mobile";
import { Text } from "react-native";
import LoanPayeeTagged from "./LoanPayeeTagged";
import LoanPayeeUntagged from "./LoanPayeeUntagged";
import { useLoanPayeeActions } from "./useLoanPayeeActions";

interface TransactionLoanPayeeSectionProps {
  transaction: Transaction;
  canWrite: boolean;
}

/** On a transaction: count every payment to this payee as a mortgage or a loan, or take that back. Writers only. */
export default function TransactionLoanPayeeSection({ transaction, canWrite }: TransactionLoanPayeeSectionProps) {
  const { colors, fontSize, spacing } = useTheme();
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

  if (!currentData) {
    return (
      <LoadingRegion label="Checking the payee" style={{ gap: spacing.sm }} testID="loan-payee-skeleton">
        <Skeleton height={16} width="40%" />
        <Skeleton height={44} />
      </LoadingRegion>
    );
  }

  if (!currentData.can_tag) return null;
  if (currentData.kind !== null) return <LoanPayeeTagged actions={actions} kind={currentData.kind} payee={currentData.payee} />;
  return <LoanPayeeUntagged actions={actions} payee={currentData.payee} />;
}
