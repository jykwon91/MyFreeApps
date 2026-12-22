import { ASK_COPY } from "@mygamingassistant/api-client/wow/data/ask/askCopy";
import type { AskNoResultsCard } from "@mygamingassistant/api-client/wow/types/ask/askNoResultsCard";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";

/** A tool found nothing for what was asked. */
export default function NoResultsCard({ card }: { card: AskNoResultsCard }) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <Text style={{ padding: spacing.md, borderWidth: 1, borderStyle: "dashed", borderRadius: radius.md, borderColor: colors.border, fontSize: fontSize.md, color: colors.mutedForeground }}>
      {ASK_COPY.noResults(card.query)}
    </Text>
  );
}
