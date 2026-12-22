import { ASK_COPY } from "@mygamingassistant/api-client/wow/data/ask/askCopy";
import { useAnnouncement, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { ASK_TEST_IDS } from "../../../constants/wowAsk";
import TextLink from "../shared/TextLink";

interface NewChatBarProps {
  hasChat: boolean;
  canUndo: boolean;
  onNewChat: () => void;
  onUndo: () => void;
}

/** "New chat" over the thread; for a few seconds after, "Chat cleared. Undo". */
export default function NewChatBar({ hasChat, canUndo, onNewChat, onUndo }: NewChatBarProps) {
  const { colors, spacing, fontSize } = useTheme();
  useAnnouncement(canUndo ? ASK_COPY.chatCleared : undefined, "polite");
  if (canUndo) {
    return (
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: spacing.sm }} testID={ASK_TEST_IDS.undo}>
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{ASK_COPY.chatCleared}</Text>
        <TextLink isAction label={ASK_COPY.undo} onPress={onUndo} />
      </View>
    );
  }
  if (!hasChat) return null;
  return (
    <View style={{ alignItems: "flex-end" }} testID={ASK_TEST_IDS.newChat}>
      <TextLink isAction label={ASK_COPY.newChat} onPress={onNewChat} />
    </View>
  );
}
