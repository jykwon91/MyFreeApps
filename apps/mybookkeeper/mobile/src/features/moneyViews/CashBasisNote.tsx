import { CASH_BASIS_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/cashBasisMessages";
import { formatAccountDate } from "@mybookkeeper/api-client/utils/financialAccountFormat";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";

interface CashBasisNoteProps {
  /** "YYYY-MM-DD", or null when no bank feed has brought anything in. */
  bankHistoryStart: string | null;
}

/** The one line that says which rows a cash view counts. */
export default function CashBasisNote({ bankHistoryStart }: CashBasisNoteProps) {
  const { colors, fontSize } = useTheme();
  return (
    <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }} testID="cash-basis-note">
      {bankHistoryStart ? MSG.fromBankHistory(formatAccountDate(bankHistoryStart)) : MSG.noBankHistory}
    </Text>
  );
}
