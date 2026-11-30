import { LoadingRegion, SectionError, Skeleton, useTheme } from "@platform/mobile";
import { router } from "expo-router";
import { Text, View } from "react-native";
import { DUPLICATES_LINK } from "../../constants/duplicates";
import { DOCUMENTS_NEEDING_A_LOOK_LINK, GMAIL_REAUTH_WAITING, HOME_SECTION_RETRY, INTEGRATIONS_LINK, PAYMENT_REVIEW_LINK, RECEIPTS_LINK } from "../../constants/home";
import { NO_FILTERS, TRANSACTION_VIEW } from "../../constants/transactionFilters";
import type { WaitingBodyProps } from "../../types/WaitingBodyProps";
import { duplicateCountLine } from "../duplicates/duplicateDisplay";
import { transactionsLink } from "../transactions/transactionFilters";
import { documentsWaiting, paymentsWaiting, receiptsWaiting, transactionsWaiting } from "./homeDisplay";
import HomeLinkRow from "./HomeLinkRow";

export default function WaitingBody({
  isLoading,
  isCaughtUp,
  transactionCount,
  documentCount,
  receiptCount,
  paymentCount,
  duplicateCount,
  needsReauth,
  failedMessage,
  onRetry,
}: WaitingBodyProps) {
  const { colors, spacing, fontSize } = useTheme();

  if (isLoading) {
    return (
      <LoadingRegion label="Loading what's waiting for you" style={{ gap: spacing.sm }}>
        <Skeleton height={20} width="60%" />
        <Skeleton height={20} width="50%" />
      </LoadingRegion>
    );
  }
  if (isCaughtUp) {
    return <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>You're all caught up.</Text>;
  }
  return (
    <View style={{ gap: spacing.sm }}>
      {transactionCount ? (
        <HomeLinkRow
          label={transactionsWaiting(transactionCount)}
          onPress={() => router.navigate(transactionsLink({ ...NO_FILTERS, view: TRANSACTION_VIEW.REVIEW }))}
        />
      ) : null}
      {documentCount ? (
        <HomeLinkRow label={documentsWaiting(documentCount)} onPress={() => router.navigate(DOCUMENTS_NEEDING_A_LOOK_LINK)} />
      ) : null}
      {receiptCount ? <HomeLinkRow label={receiptsWaiting(receiptCount)} onPress={() => router.navigate(RECEIPTS_LINK)} /> : null}
      {paymentCount ? <HomeLinkRow label={paymentsWaiting(paymentCount)} onPress={() => router.navigate(PAYMENT_REVIEW_LINK)} /> : null}
      {duplicateCount ? <HomeLinkRow label={duplicateCountLine(duplicateCount)} onPress={() => router.navigate(DUPLICATES_LINK)} /> : null}
      {needsReauth ? <HomeLinkRow label={GMAIL_REAUTH_WAITING} onPress={() => router.navigate(INTEGRATIONS_LINK)} /> : null}
      {failedMessage ? <SectionError message={failedMessage} onRetry={onRetry} retryLabel={HOME_SECTION_RETRY} /> : null}
    </View>
  );
}
