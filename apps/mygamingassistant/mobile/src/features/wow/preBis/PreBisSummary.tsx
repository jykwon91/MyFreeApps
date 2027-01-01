import { PRE_BIS_COPY } from "@mygamingassistant/api-client/wow/data/preBis/preBisCopy";
import type { PreBisProgress } from "@mygamingassistant/api-client/wow/types/preBis/preBisProgress";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PRE_BIS_TEST_IDS } from "../../../constants/wowPreBis";

/** How many slots are done and the next dungeon to run. Plain text: it changes as the player ticks, and the change is read out separately. */
export default function PreBisSummary({ progress }: { progress: PreBisProgress }) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const [next] = progress.runs;
  return (
    <View style={{ gap: spacing.xs, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={PRE_BIS_TEST_IDS.summary}>
      <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{PRE_BIS_COPY.slotsDone(progress.done, progress.withPick, progress.unknown)}</Text>
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{next ? PRE_BIS_COPY.nextRun(next.instance.name, next.slots) : PRE_BIS_COPY.noRunLeft}</Text>
    </View>
  );
}
