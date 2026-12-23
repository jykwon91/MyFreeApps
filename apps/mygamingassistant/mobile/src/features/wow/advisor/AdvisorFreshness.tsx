import { ADVISOR_COPY } from "@mygamingassistant/api-client/wow/data/advisor/advisorCopy";
import { freshnessNotes } from "@mygamingassistant/api-client/wow/lib/advisor/freshnessNotes";
import type { AdvisorFreshness as Freshness } from "@mygamingassistant/api-client/wow/types/advisor/advisorFreshness";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { ADVISOR_TEST_IDS } from "../../../constants/wowAdvisor";
import { useWowToneColors } from "../../../hooks/useWowToneColors";

/** How old each source is; an old one is marked in words as well as colour. */
export default function AdvisorFreshness({ freshness }: { freshness: Freshness }) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const tones = useWowToneColors();
  return (
    <View
      accessibilityLabel={ADVISOR_COPY.freshnessLabel}
      style={{ gap: spacing.xs, padding: spacing.lg, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}
      testID={ADVISOR_TEST_IDS.freshness}
    >
      {freshnessNotes(freshness).map((note) => (
        <Text key={note.id} style={{ fontSize: fontSize.md, color: note.stale ? tones.warning : colors.mutedForeground }}>
          <Text style={{ fontWeight: "600", color: colors.foreground }}>{`${note.label}: `}</Text>
          {note.text}
        </Text>
      ))}
    </View>
  );
}
