import { splitAtLevel } from "@mygamingassistant/api-client/wow/lib/trainers/levelUnlocks";
import type { LevelUnlocks } from "@mygamingassistant/api-client/wow/types/trainers/levelUnlocks";
import { useTheme } from "@platform/mobile";
import { useState } from "react";
import { Text, View } from "react-native";
import { TRAINERS_MESSAGES } from "../../../constants/wowTrainers";
import TextLink from "../shared/TextLink";
import LevelCard from "./LevelCard";

interface LevelLadderProps {
  ladder: readonly LevelUnlocks[];
  /** Your level; the levels below it fold away, and the first one at or above it is marked next. */
  level: number | null;
}

/** Every level something unlocks at, lowest first, with the levels you've passed folded away. */
export default function LevelLadder({ ladder, level }: LevelLadderProps) {
  const { colors, spacing, fontSize } = useTheme();
  const [showPassed, setShowPassed] = useState(false);
  const { passed, ahead } = splitAtLevel(ladder, level);
  return (
    <View style={{ gap: spacing.sm }}>
      {passed.length ? (
        <TextLink
          isExpanded={showPassed}
          label={showPassed ? TRAINERS_MESSAGES.hidePassed : TRAINERS_MESSAGES.showPassed(passed[0].level, passed[passed.length - 1].level)}
          onPress={() => setShowPassed((open) => !open)}
        />
      ) : null}
      {showPassed ? passed.map((entry) => <LevelCard entry={entry} isNext={false} key={entry.level} />) : null}
      {ahead.map((entry, index) => (
        <LevelCard entry={entry} isNext={level !== null && index === 0} key={entry.level} />
      ))}
      {!ahead.length ? <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{TRAINERS_MESSAGES.nothingLeft}</Text> : null}
    </View>
  );
}
