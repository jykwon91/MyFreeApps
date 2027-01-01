import { ASK_COPY } from "@mygamingassistant/api-client/wow/data/ask/askCopy";
import type { AskMacrosCard } from "@mygamingassistant/api-client/wow/types/ask/askMacrosCard";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import MacroCard from "../../macros/MacroCard";
import AskCard from "./AskCard";
import AskCardLink from "./AskCardLink";

/** Ready-made macros, each the Macros page's own card with its Copy and Share buttons. */
export default function MacrosCard({ card }: { card: AskMacrosCard }) {
  const { colors, fontSize } = useTheme();
  return (
    <AskCard>
      {card.macros.map((macro) => (
        <MacroCard key={macro.id} summary={macro.summary} text={macro.text} title={macro.title} unconfirmed={macro.unconfirmed} />
      ))}
      {card.total > card.macros.length ? (
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{ASK_COPY.macrosMore(card.total, card.macros.length)}</Text>
      ) : null}
      <AskCardLink href={card.pageHref} label={ASK_COPY.openMacros} />
    </AskCard>
  );
}
