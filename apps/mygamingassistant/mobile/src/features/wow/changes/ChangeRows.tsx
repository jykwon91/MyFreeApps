import { CHANGES_COPY } from "@mygamingassistant/api-client/wow/data/changes/changesCopy";
import type { ChangeRow } from "@mygamingassistant/api-client/wow/types/changes/changeRow";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { CHANGE_MESSAGES, CHANGES_TEST_IDS } from "../../../constants/wowChanges";

function Side({ side, value }: { side: string; value: string | null }) {
  const { colors, fontSize } = useTheme();
  const text = { fontSize: fontSize.sm, color: colors.foreground };
  return (
    // A dash alone would be read as a dash.
    <Text accessibilityLabel={`${side}: ${value ?? CHANGE_MESSAGES.notThere}`} style={text}>
      <Text style={{ color: colors.mutedForeground }}>{side}: </Text>
      {value ?? CHANGES_COPY.notThere}
    </Text>
  );
}

/** Each line stacked: what changed, then Classic's side, then Forever's. A side the game doesn't have shows as a dash. */
export default function ChangeRows({ rows }: { rows: readonly ChangeRow[] }) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View>
      {rows.map(([label, classic, forever], index) => (
        <View
          key={`${label}-${index}`}
          style={{ gap: spacing.xs, paddingVertical: spacing.sm, borderTopWidth: 1, borderColor: colors.border }}
          testID={CHANGES_TEST_IDS.row}
        >
          <Text style={{ fontSize: fontSize.sm, fontWeight: "600", color: colors.foreground }}>{label}</Text>
          <Side side={CHANGES_COPY.rowClassic} value={classic} />
          <Side side={CHANGES_COPY.rowForever} value={forever} />
        </View>
      ))}
    </View>
  );
}
