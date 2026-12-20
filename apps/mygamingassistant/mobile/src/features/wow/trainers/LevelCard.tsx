import type { LevelUnlocks } from "@mygamingassistant/api-client/wow/types/trainers/levelUnlocks";
import { Chip, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { TRAINER_TEST_IDS, TRAINERS_MESSAGES } from "../../../constants/wowTrainers";
import LevelUnlockRow from "./LevelUnlockRow";

interface LevelCardProps {
  entry: LevelUnlocks;
  /** Your next training visit. */
  isNext: boolean;
}

/** One level and everything that unlocks at it. */
export default function LevelCard({ entry, isNext }: LevelCardProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View
      style={{ gap: spacing.sm, padding: spacing.md, borderWidth: isNext ? 2 : 1, borderRadius: radius.md, borderColor: isNext ? colors.primary : colors.border, backgroundColor: colors.card }}
      testID={TRAINER_TEST_IDS.level}
    >
      <View accessible accessibilityRole="header" style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <Text style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>{TRAINERS_MESSAGES.levelLabel(entry.level)}</Text>
        {isNext ? <Chip label={TRAINERS_MESSAGES.next} tone="info" /> : null}
      </View>
      {entry.unlocks.map((unlock) => (
        <LevelUnlockRow key={unlock.spell} unlock={unlock} />
      ))}
    </View>
  );
}
