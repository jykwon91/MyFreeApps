import { useGetLinkedInSummaryQuery } from "@myjobhunter/api-client/store/linkedinConnectionsApi";
import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { Pressable, Text } from "react-native";
import { PHONE_CONNECTIONS_MESSAGES as PHONE } from "../../constants/connections";
import type { ConnectionsEntryProps } from "../../types/ConnectionsEntryProps";

/** A line above a long list that says where the import is, since its card is at the end. Nothing until the summary is known. */
export default function ConnectionsEntry({ onPress }: ConnectionsEntryProps) {
  const { colors, fontSize } = useTheme();
  const { data } = useGetLinkedInSummaryQuery();
  if (!data) return null;
  const text = data.count > 0 ? PHONE.entryImported(data.count) : PHONE.entryPrompt;
  return (
    <Pressable accessibilityHint={PHONE.entryHint} accessibilityRole="button" onPress={onPress} style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: "center" }} testID="connections-entry">
      <Text style={{ fontSize: fontSize.sm, color: colors.primary, textDecorationLine: "underline" }}>{text}</Text>
    </Pressable>
  );
}
