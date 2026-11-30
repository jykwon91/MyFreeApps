import { PERSONAL_TRANSFER_LABELS as L, PERSONAL_TRANSFER_SENDERS_COLLAPSED } from "@mybookkeeper/api-client/constants/personalTransferLabels";
import { useGetPersonalTransferSendersQuery } from "@mybookkeeper/api-client/store/personalTransferApi";
import { LoadingButton, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Text, View } from "react-native";
import { PERSONAL_TRANSFER_SENDER_MESSAGES as MESSAGES } from "../../constants/personalTransferSenders";
import { useCanWrite } from "../workspace/useCanWrite";
import PersonalTransferSenderRow from "./PersonalTransferSenderRow";
import PersonalTransferSendersSkeleton from "./PersonalTransferSendersSkeleton";
import { usePersonalTransferSenderActions } from "./usePersonalTransferSenderActions";

export default function PersonalTransferSendersBody() {
  const { colors, spacing, fontSize } = useTheme();
  const canWrite = useCanWrite();
  const { currentData, error, isFetching, refetch } = useGetPersonalTransferSendersQuery();
  const { forgettingId, askToForget } = usePersonalTransferSenderActions(refetch);
  const [showAll, setShowAll] = useState(false);
  const noteStyle = { fontSize: fontSize.md, color: colors.mutedForeground };

  if (currentData === undefined && !error) return <PersonalTransferSendersSkeleton />;
  if (currentData === undefined) {
    return (
      <View style={{ gap: spacing.md }}>
        <Text style={noteStyle}>{L.sendersLoadError}</Text>
        <LoadingButton isLoading={isFetching} onPress={() => void refetch()} variant="secondary">
          {MESSAGES.tryAgain}
        </LoadingButton>
      </View>
    );
  }
  if (currentData.length === 0) return <Text style={noteStyle}>{L.sendersEmpty}</Text>;

  const visible = showAll ? currentData : currentData.slice(0, PERSONAL_TRANSFER_SENDERS_COLLAPSED);
  const hasMore = currentData.length > PERSONAL_TRANSFER_SENDERS_COLLAPSED;
  const toggleLabel = showAll ? L.sendersShowFewer : L.sendersShowAll(currentData.length);
  return (
    <View>
      {visible.map((sender) => (
        <PersonalTransferSenderRow
          canWrite={canWrite}
          isBusy={forgettingId !== null}
          isForgetting={forgettingId === sender.id}
          key={sender.id}
          onForget={askToForget}
          sender={sender}
        />
      ))}
      {hasMore ? (
        <LoadingButton onPress={() => setShowAll((value) => !value)} variant="ghost">
          {toggleLabel}
        </LoadingButton>
      ) : null}
    </View>
  );
}
