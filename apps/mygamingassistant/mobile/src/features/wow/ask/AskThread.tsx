import type { AskChatState } from "@mygamingassistant/api-client/wow/types/ask/askChatState";
import type { AskToolDataState } from "@mygamingassistant/api-client/wow/types/ask/askToolDataState";
import { useTheme } from "@platform/mobile";
import { View } from "react-native";
import { ASK_TEST_IDS } from "../../../constants/wowAsk";
import AskTurn from "./AskTurn";

interface AskThreadProps {
  chat: AskChatState;
  tools: AskToolDataState;
  onCancel: () => void;
}

/** The conversation: each question, its answer and cards; the one being answered shows what is happening. */
export default function AskThread({ chat, tools, onCancel }: AskThreadProps) {
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing.xl }} testID={ASK_TEST_IDS.thread}>
      {chat.turns.map((turn) => (
        <AskTurn chat={chat} key={turn.key} onCancel={onCancel} tools={tools} turn={turn} />
      ))}
    </View>
  );
}
