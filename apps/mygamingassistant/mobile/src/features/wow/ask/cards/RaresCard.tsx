import { ASK_COPY } from "@mygamingassistant/api-client/wow/data/ask/askCopy";
import { raresMetaLine } from "@mygamingassistant/api-client/wow/lib/ask/askCardText";
import type { AskRaresCard } from "@mygamingassistant/api-client/wow/types/ask/askRaresCard";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import AskCard from "./AskCard";
import AskCardLink from "./AskCardLink";
import AskSpotsPicker from "./AskSpotsPicker";

/** Rares that fit the level, nearest the player's zone first, on a small map: and the Rares list. */
export default function RaresCard({ card }: { card: AskRaresCard }) {
  const { colors, fontSize } = useTheme();
  return (
    <AskCard heading={ASK_COPY.raresHeading(card.level)}>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{raresMetaLine(card.origin, card.rows.length, card.total)}</Text>
      <AskSpotsPicker origin={card.origin} rows={card.rows} />
      <AskCardLink href={card.pageHref} label={ASK_COPY.openRares} />
    </AskCard>
  );
}
