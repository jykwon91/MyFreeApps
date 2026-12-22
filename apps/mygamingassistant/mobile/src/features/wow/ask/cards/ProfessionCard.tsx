import { ASK_COPY } from "@mygamingassistant/api-client/wow/data/ask/askCopy";
import type { AskProfessionCard } from "@mygamingassistant/api-client/wow/types/ask/askProfessionCard";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { ASK_STEP_ICON_SIZE } from "../../../../constants/wowAsk";
import GameIcon from "../../shared/GameIcon";
import ProvenanceBadge from "../../shared/ProvenanceBadge";
import AskCard from "./AskCard";
import AskCardLink from "./AskCardLink";

/** The next steps of the site's route for a profession, from the player's skill: and the full guide. */
export default function ProfessionCard({ card }: { card: AskProfessionCard }) {
  const { colors, spacing, fontSize } = useTheme();
  const muted = { fontSize: fontSize.sm, color: colors.mutedForeground };
  return (
    <AskCard heading={ASK_COPY.professionHeading(card.label, card.skill)}>
      {card.rows.length ? (
        card.rows.map((row) => (
          <View key={`${row.skill}-${row.name}`} style={{ gap: spacing.xs }}>
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
              {row.icon ? <GameIcon icon={row.icon} kind="spell" size={ASK_STEP_ICON_SIZE} /> : null}
              <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{`${row.skill} ${row.name}`}</Text>
              {row.provenance ? <ProvenanceBadge {...row.provenance} /> : null}
            </View>
            {row.lines.map((line) => (
              <Text key={line} style={muted}>
                {line}
              </Text>
            ))}
          </View>
        ))
      ) : (
        <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{ASK_COPY.professionDone}</Text>
      )}
      {card.more > 0 ? <Text style={muted}>{ASK_COPY.professionMore(card.more)}</Text> : null}
      {card.priced ? <Text style={muted}>{ASK_COPY.pricedNote}</Text> : null}
      <AskCardLink href={card.pageHref} label={ASK_COPY.openProfession(card.label)} />
    </AskCard>
  );
}
