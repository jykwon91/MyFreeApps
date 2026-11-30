import { useGetAttributionReviewQueueQuery } from "@mybookkeeper/api-client/store/attributionApi";
import { useGetPersonalTransferSendersQuery } from "@mybookkeeper/api-client/store/personalTransferApi";
import { EmptyState, StaleDataBanner, useRefresh, useTheme } from "@platform/mobile";
import { FlatList, Text, View } from "react-native";
import { PAYMENT_REVIEW_MESSAGES as MESSAGES } from "../../constants/paymentReview";
import { useCanWrite } from "../workspace/useCanWrite";
import { queueCountLine } from "./paymentReviewDisplay";
import PaymentReviewFooter from "./PaymentReviewFooter";
import PaymentReviewRow from "./PaymentReviewRow";
import PaymentReviewSkeleton from "./PaymentReviewSkeleton";

export default function PaymentReviewScreen() {
  const { colors, spacing, fontSize } = useTheme();
  const canWrite = useCanWrite();
  const { currentData, error, isFetching, refetch } = useGetAttributionReviewQueueQuery();
  const { error: sendersError, refetch: refetchSenders } = useGetPersonalTransferSendersQuery();
  const { refresh, refreshControl } = useRefresh(async () => {
    await Promise.all([refetch(), refetchSenders()]);
  }, [error, sendersError]);
  const rows = currentData?.items ?? [];
  const waiting = (currentData?.pending_count ?? 0) - rows.length;

  // Clearing the loaded rows leaves more on the server, and that isn't caught up.
  const isCaughtUp = currentData !== undefined && currentData.pending_count === 0;
  const emptyList = isCaughtUp ? (
    <EmptyState body={MESSAGES.noneBody} heading={MESSAGES.noneHeading} />
  ) : isFetching ? (
    <PaymentReviewSkeleton />
  ) : (
    <EmptyState action={{ label: MESSAGES.tryAgain, onPress: refresh }} body={MESSAGES.checkConnection} heading={MESSAGES.couldntLoad} />
  );

  return (
    <FlatList
      ListEmptyComponent={emptyList}
      ListFooterComponent={<PaymentReviewFooter waiting={rows.length > 0 ? waiting : 0} />}
      ListHeaderComponent={
        rows.length > 0 ? (
          <View style={{ gap: spacing.sm, padding: spacing.lg }}>
            <StaleDataBanner isShown={Boolean(error)} />
            {canWrite ? null : <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{MESSAGES.viewOnly}</Text>}
            <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
              {queueCountLine(currentData?.pending_count ?? rows.length)}
            </Text>
          </View>
        ) : undefined
      }
      contentInsetAdjustmentBehavior="automatic"
      data={rows}
      keyExtractor={(item) => item.id}
      refreshControl={refreshControl}
      renderItem={({ item }) => <PaymentReviewRow canWrite={canWrite} item={item} />}
      testID="payment-review-list"
    />
  );
}
