import { ASK_COPY } from "@mygamingassistant/api-client/wow/data/ask/askCopy";
import { dungeonSummaryLine } from "@mygamingassistant/api-client/wow/lib/ask/askCardText";
import { dungeonHref } from "@mygamingassistant/api-client/wow/lib/ask/askLinks";
import type { AskDungeonCard } from "@mygamingassistant/api-client/wow/types/ask/askDungeonCard";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import AskCard from "./AskCard";
import AskCardLink from "./AskCardLink";

/** A dungeon's levels, where its door is and its bosses in order, with a link to its page. */
export default function DungeonCard({ card }: { card: AskDungeonCard }) {
  const { colors, spacing, fontSize } = useTheme();
  const body = { fontSize: fontSize.md, color: colors.foreground };
  return (
    <AskCard heading={card.name}>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{dungeonSummaryLine(card)}</Text>
      {card.matchedBoss ? <Text style={body}>{ASK_COPY.bossMatch(card.matchedBoss)}</Text> : null}
      {card.bosses.length ? (
        <View style={{ gap: spacing.xs }}>
          <Text accessibilityRole="header" style={{ fontSize: fontSize.sm, fontWeight: "600", color: colors.mutedForeground }}>
            {ASK_COPY.bossesHeading}
          </Text>
          {card.bosses.map((boss, i) => (
            <Text key={boss} style={body}>{`${i + 1}. ${boss}`}</Text>
          ))}
        </View>
      ) : null}
      <AskCardLink href={dungeonHref(card.slug)} label={ASK_COPY.openDungeon} />
    </AskCard>
  );
}
