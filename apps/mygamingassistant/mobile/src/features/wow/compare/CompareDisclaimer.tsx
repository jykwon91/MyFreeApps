import { COMPARE_COPY } from "@mygamingassistant/api-client/wow/data/compare/compareCopy";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { COMPARE_TEST_IDS } from "../../../constants/wowCompare";
import { useWowToneColors } from "../../../hooks/useWowToneColors";

/** Over every score: the numbers are estimates, and Forever's are unknown. Plain text: a note there when the screen opens is never announced. */
export default function CompareDisclaimer() {
  const { colors, spacing, radius, fontSize } = useTheme();
  const tones = useWowToneColors();
  return (
    <View style={{ gap: spacing.xs, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: tones.warning }} testID={COMPARE_TEST_IDS.disclaimer}>
      <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: tones.warning }}>{COMPARE_COPY.disclaimerTitle}</Text>
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{COMPARE_COPY.disclaimerBody}</Text>
    </View>
  );
}
