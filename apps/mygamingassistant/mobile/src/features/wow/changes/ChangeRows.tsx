import { CHANGES_COPY } from "@mygamingassistant/api-client/wow/data/changes/changesCopy";
import type { ChangeRow } from "@mygamingassistant/api-client/wow/types/changes/changeRow";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { CHANGES_TEST_IDS } from "../../../constants/wowChanges";
import ChangeSide from "./ChangeSide";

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
          <ChangeSide side={CHANGES_COPY.rowClassic} value={classic} />
          <ChangeSide side={CHANGES_COPY.rowForever} value={forever} />
        </View>
      ))}
    </View>
  );
}
