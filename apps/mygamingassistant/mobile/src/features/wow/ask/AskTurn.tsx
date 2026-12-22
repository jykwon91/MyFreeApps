import type { AskChatState } from "@mygamingassistant/api-client/wow/types/ask/askChatState";
import type { AskToolDataState } from "@mygamingassistant/api-client/wow/types/ask/askToolDataState";
import type { AskTurnView } from "@mygamingassistant/api-client/wow/types/ask/askTurnView";
import { useTheme } from "@platform/mobile";
import { useContext, useEffect, useState, type ComponentRef } from "react";
import { View } from "react-native";
import { ASK_TEST_IDS } from "../../../constants/wowAsk";
import { ScrollBackContext } from "../shared/ScrollBackContext";
import AskProgress from "./AskProgress";
import AssistantTurn from "./AssistantTurn";
import UserBubble from "./UserBubble";

interface AskTurnProps {
  turn: AskTurnView;
  chat: AskChatState;
  tools: AskToolDataState;
  /** Cancel, which also says where the question went (so the chat's own cancel isn't called directly). */
  onCancel: () => void;
}

/** One question with its answer; while it is being answered, it is brought to the top of the screen and shows what is happening. */
export default function AskTurn({ turn, chat, tools, onCancel }: AskTurnProps) {
  const { spacing } = useTheme();
  const scrollBack = useContext(ScrollBackContext);
  const [view, setView] = useState<ComponentRef<typeof View> | null>(null);
  const { pending } = turn;
  useEffect(() => {
    if (pending && view !== null) scrollBack(view);
  }, [pending, view, scrollBack]);
  return (
    <View collapsable={false} ref={setView} style={{ gap: spacing.md }} testID={ASK_TEST_IDS.turn}>
      <UserBubble question={turn.question} />
      <AssistantTurn tools={tools} turn={turn} />
      {pending ? <AskProgress busySince={chat.busySince} onCancel={onCancel} phase={chat.phase} steps={chat.steps} /> : null}
    </View>
  );
}
