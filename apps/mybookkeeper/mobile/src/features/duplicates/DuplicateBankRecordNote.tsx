import type { DuplicateTransaction } from "@mybookkeeper/api-client/types/transaction/DuplicateTransaction";
import { bankRecordNote } from "@mybookkeeper/api-client/utils/bankRecord";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";

/** Says that the bank's amount and date are the ones kept, when a side came from the bank. */
export default function DuplicateBankRecordNote({ txnA, txnB }: { txnA: DuplicateTransaction; txnB: DuplicateTransaction }) {
  const { colors, fontSize } = useTheme();
  const note = bankRecordNote(txnA, txnB);
  if (note === null) return null;
  return <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{note}</Text>;
}
