import { CHAT_TURNSTILE_ACTION } from "@mygamingassistant/api-client/wow/data/ask/askChatWire";
import { ASK_COPY } from "@mygamingassistant/api-client/wow/data/ask/askCopy";
import { ASK_PHASE } from "@mygamingassistant/api-client/wow/data/ask/askPhases";
import { useAskChat } from "@mygamingassistant/api-client/wow/hooks/ask/useAskChat";
import { useAskTurnstile } from "@mygamingassistant/api-client/wow/hooks/ask/useAskTurnstile";
import type { AskToolDataState } from "@mygamingassistant/api-client/wow/types/ask/askToolDataState";
import { Banner, useAnnouncement, useTheme } from "@platform/mobile";
import { useCallback, useState } from "react";
import { AccessibilityInfo, Keyboard, Text } from "react-native";
import { ASK_MESSAGES, ASK_TEST_ID, ASK_TEST_IDS } from "../../../constants/wowAsk";
import HumanCheck from "../shared/HumanCheck";
import WowFormScroll from "../shared/WowFormScroll";
import type { AskSpokenAnswer } from "../../../types/AskSpokenAnswer";
import AskComposer from "./AskComposer";
import AskEmptyState from "./AskEmptyState";
import AskErrorNotice from "./AskErrorNotice";
import AskLocation from "./AskLocation";
import AskThread from "./AskThread";
import NewChatBar from "./NewChatBar";

/** The chat once its data has loaded: location, thread (or examples), notices and the human check, with the question box pinned below. */
export default function AskLoaded({ tools }: { tools: AskToolDataState }) {
  const { colors, fontSize } = useTheme();
  const turnstile = useAskTurnstile();
  const chat = useAskChat(tools.data, turnstile);
  const { ask, cancel } = chat;
  const busy = chat.phase !== ASK_PHASE.idle;
  const last = chat.turns[chat.turns.length - 1];
  // An answer is read out once, when it arrives: not the one a restored chat opens on, and not again when Cancel or a failure
  // puts the chat back to the answer before the question. `said` holds the latest answer to read, until the next one arrives.
  const [said, setSaid] = useState<AskSpokenAnswer>({ count: chat.answered });
  if (!busy && chat.answered !== said.count) setSaid({ count: chat.answered, answer: last?.answer || undefined });
  useAnnouncement(said.answer, "polite", { onChangeOnly: true, repeatKey: said.count });
  // Like Send: an example sends the question, so the keyboard (if the box was focused) gets out of the way of the answer.
  const askExample = useCallback(
    (question: string) => {
      Keyboard.dismiss();
      ask(question);
    },
    [ask],
  );
  const cancelAndSay = useCallback(() => {
    cancel();
    AccessibilityInfo.announceForAccessibility(ASK_MESSAGES.cancelled);
  }, [cancel]);
  let sendBlockedReason: string | null = null;
  if (chat.full) sendBlockedReason = ASK_COPY.chatFull;
  else if (chat.blocked) sendBlockedReason = ASK_MESSAGES.sendBlocked;
  const muted = { fontSize: fontSize.sm, color: colors.mutedForeground };
  return (
    <WowFormScroll bar={<AskComposer busy={busy} disabledReason={sendBlockedReason} onChange={chat.setDraft} onSend={ask} value={chat.draft} />} testID={ASK_TEST_ID}>
      <Text style={muted} testID={ASK_TEST_IDS.intro}>
        {ASK_COPY.subtitle}
      </Text>
      <AskLocation tools={tools} />
      <Text style={muted}>{ASK_COPY.locationHelp}</Text>
      <NewChatBar canUndo={chat.canUndo} hasChat={chat.turns.length > 0} onNewChat={chat.newChat} onUndo={chat.undoNewChat} />
      {chat.turns.length ? <AskThread chat={chat} onCancel={cancelAndSay} tools={tools} /> : <AskEmptyState disabled={busy || chat.blocked} onPick={askExample} />}
      {chat.failure ? <AskErrorNotice failure={chat.failure} key={chat.failure.at} onNewChat={chat.newChat} onRetry={chat.retry} /> : null}
      {chat.full ? <Banner message={ASK_COPY.chatFull} tone="info" /> : null}
      <HumanCheck action={CHAT_TURNSTILE_ACTION} collapseWhenDone turnstile={turnstile.widget} />
    </WowFormScroll>
  );
}
