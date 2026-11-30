import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import type { PaymentReviewFooterProps } from "../../types/PaymentReviewFooterProps";
import { moreWaitingLine } from "./paymentReviewDisplay";
import PersonalTransferSenders from "./PersonalTransferSenders";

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
