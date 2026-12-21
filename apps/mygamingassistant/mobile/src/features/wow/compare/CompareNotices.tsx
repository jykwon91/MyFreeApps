import { COMPARE_COPY } from "@mygamingassistant/api-client/wow/data/compare/compareCopy";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { COMPARE_TEST_IDS } from "../../../constants/wowCompare";
import BulletLine from "../shared/BulletLine";

interface CompareNoticesProps {
  warnings: readonly string[];
  unparsedEffects: readonly string[];
}

/** Reader warnings, plus the effects that couldn't be turned into stats (and so aren't scored). */
export default function CompareNotices({ warnings, unparsedEffects }: CompareNoticesProps) {
  const { colors, spacing, fontSize } = useTheme();
  if (warnings.length === 0 && unparsedEffects.length === 0) return null;
  return (
    <View style={{ gap: spacing.sm }} testID={COMPARE_TEST_IDS.notices}>
      {warnings.map((warning, at) => (
        <BulletLine key={`${at}-${warning}`} size="sm" text={warning} />
      ))}
      {unparsedEffects.length > 0 ? (
        <View style={{ gap: spacing.xs }}>
          <Text style={{ fontSize: fontSize.sm, fontWeight: "600", color: colors.mutedForeground }}>{COMPARE_COPY.unparsedHeading}</Text>
          {unparsedEffects.map((effect, at) => (
            <BulletLine isMuted key={`${at}-${effect}`} size="sm" text={effect} />
          ))}
        </View>
      ) : null}
    </View>
  );
}
