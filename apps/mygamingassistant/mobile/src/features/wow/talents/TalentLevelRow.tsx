import { MAX_TALENT_LEVEL, MIN_TALENT_LEVEL } from "@mygamingassistant/api-client/wow/data/talents/talentConfig";
import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import Minus from "lucide-react-native/icons/minus";
import Plus from "lucide-react-native/icons/plus";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import NumberField from "../../../components/NumberField";
import { TALENT_MESSAGES, TALENTS_TEST_IDS } from "../../../constants/wowTalents";

interface TalentLevelRowProps {
  level: number;
  /** The lowest level the spent points allow. */
  minLevel: number;
  spent: number;
  available: number;
  /** Told a level in range (10 to 60); the build lifts one below `minLevel` to it. */
  onChange: (level: number) => void;
}

/** Level 10 to 60 with − and +, and how many points that level has spent. A typed level too low for the points snaps up, and says so. */
export default function TalentLevelRow({ level, minLevel, spent, available, onChange }: TalentLevelRowProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const [snappedTo, setSnappedTo] = useState<number | null>(null);
  // Counted up on a snap, so the field puts the level in use back where it had typed a lower one.
  const [snapCount, setSnapCount] = useState(0);

  function change(next: number) {
    const isTooLow = next < minLevel;
    setSnappedTo(isTooLow ? minLevel : null);
    if (isTooLow) setSnapCount((count) => count + 1);
    onChange(next);
  }

  const button = (isEnabled: boolean) => ({
    width: MIN_TOUCH_TARGET,
    height: MIN_TOUCH_TARGET,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    borderWidth: 1,
    borderRadius: radius.md,
    borderColor: isEnabled ? colors.inputBorder : colors.border,
  });
  const color = (isEnabled: boolean) => (isEnabled ? colors.foreground : colors.mutedForeground);
  const canGoDown = level > minLevel;
  const canGoUp = level < MAX_TALENT_LEVEL;

  return (
    <View style={{ gap: spacing.sm }} testID={TALENTS_TEST_IDS.level}>
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: spacing.sm }}>
        <Pressable accessibilityLabel={TALENT_MESSAGES.levelDown} accessibilityRole="button" accessibilityState={{ disabled: !canGoDown }} disabled={!canGoDown} onPress={() => change(level - 1)} style={button(canGoDown)}>
          <Minus color={color(canGoDown)} size={fontSize.lg} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <NumberField clearToken={snapCount} commitOn="end" emptiedAs="valueOnEntry" label={TALENT_MESSAGES.levelLabel} max={MAX_TALENT_LEVEL} min={MIN_TALENT_LEVEL} onChange={(value) => value !== null && change(value)} value={level} />
        </View>
        <Pressable accessibilityLabel={TALENT_MESSAGES.levelUp} accessibilityRole="button" accessibilityState={{ disabled: !canGoUp }} disabled={!canGoUp} onPress={() => change(level + 1)} style={button(canGoUp)}>
          <Plus color={color(canGoUp)} size={fontSize.lg} />
        </Pressable>
      </View>
      {snappedTo !== null ? (
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }} testID={TALENTS_TEST_IDS.minLevelNote}>
          {TALENT_MESSAGES.minLevelNote(snappedTo)}
        </Text>
      ) : null}
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }} testID={TALENTS_TEST_IDS.pointsSpent}>
        {TALENT_MESSAGES.pointsSpent(spent, available)}
      </Text>
    </View>
  );
}
