import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import { moreWaitingLine } from "./paymentReviewDisplay";
import PersonalTransferSenders from "./PersonalTransferSenders";

interface PaymentReviewFooterProps {
  /** Payments still on the server beyond the loaded rows; 0 says nothing. */
  waiting: number;
}

/** Under the queue, whether or not it has rows: how many more are waiting, then the senders Payment Review skips. */
export default function PaymentReviewFooter({ waiting }: PaymentReviewFooterProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <>
      {waiting > 0 ? <Text style={{ padding: spacing.lg, fontSize: fontSize.sm, color: colors.mutedForeground }}>{moreWaitingLine(waiting)}</Text> : null}
      <PersonalTransferSenders />
    </>
  );
}
