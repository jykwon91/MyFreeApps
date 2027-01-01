import { ASK_COPY } from "@mygamingassistant/api-client/wow/data/ask/askCopy";
import type { AskToolDataState } from "@mygamingassistant/api-client/wow/types/ask/askToolDataState";
import type { AskTurnView } from "@mygamingassistant/api-client/wow/types/ask/askTurnView";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { ASK_TEST_IDS } from "../../../constants/wowAsk";
import AskFollowUps from "./AskFollowUps";
import AskCardView from "./cards/AskCardView";

interface AssistantTurnProps {
  turn: AskTurnView;
  tools: AskToolDataState;
}

/** Claude's answer to one question: its text (plain, never markup), then the cards its lookups made. */
export default function AssistantTurn({ turn, tools }: AssistantTurnProps) {
  const { colors, spacing, fontSize } = useTheme();
  if (turn.answer === "" && turn.cards.length === 0) return null;
  return (
    <View style={{ gap: spacing.md }} testID={ASK_TEST_IDS.answer}>
      {turn.answer ? (
        <Text accessibilityLabel={`${ASK_COPY.assistant}: ${turn.answer}`} selectable style={{ fontSize: fontSize.md, color: colors.foreground }}>
          {turn.answer}
        </Text>
      ) : null}
      {turn.cards.map(({ id, card }) => (
        <AskCardView card={card} key={id} tools={tools} />
      ))}
      <AskFollowUps answer={turn.answer} />
    </View>
  );
}
