import { GUARDS_ATTACK_NOTE } from "@mygamingassistant/api-client/wow/data/character/characterReputationConfig";
import {
  formatStandingProgress,
  guardsAttack,
  isAtCap,
  standingToneKey,
} from "@mygamingassistant/api-client/wow/lib/character/characterReputation";
import type { CharacterReputation } from "@mygamingassistant/api-client/wow/types/character/characterReputation";
import { TONE_NAME } from "@mygamingassistant/api-client/wow/types/shared/toneName";
import { ProgressBar, useTheme, type ProgressBarProps } from "@platform/mobile";
import { Text, View } from "react-native";
import { CHARACTER_MESSAGES, CHARACTER_TEST_IDS } from "../../../../constants/wowCharacter";
import { useWowToneColors } from "../../../../hooks/useWowToneColors";

interface CharacterReputationRowProps {
  reputation: CharacterReputation;
  groupId: number;
}

const BAR_TONE: Readonly<Record<ReturnType<typeof standingToneKey>, NonNullable<ProgressBarProps["tone"]>>> = {
  [TONE_NAME.success]: "success",
  [TONE_NAME.danger]: "warning",
  [TONE_NAME.warning]: "warning",
  [TONE_NAME.caution]: "warning",
};

/** One faction: its name, the standing in words (colour only backs it up), progress, and a bar. Exalted has nothing left to earn, so no bar or numbers. */
export default function CharacterReputationRow({ reputation, groupId }: CharacterReputationRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const tones = useWowToneColors();
  const tone = standingToneKey(reputation.tier);
  const atCap = isAtCap(reputation);
  const progress = atCap ? null : formatStandingProgress(reputation);
  const guards = guardsAttack(groupId, reputation.tier);
  const label = CHARACTER_MESSAGES.reputationLabel(reputation.name, reputation.standing, progress);
  return (
    <View
      accessible
      accessibilityLabel={guards ? `${label}, ${GUARDS_ATTACK_NOTE}` : label}
      style={{ gap: spacing.xs, padding: spacing.md, borderTopWidth: 1, borderColor: colors.border }}
      testID={CHARACTER_TEST_IDS.reputationRow}
    >
      <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: spacing.md }}>
        <Text style={{ flexShrink: 1, fontSize: fontSize.md, color: colors.foreground }}>{reputation.name}</Text>
        <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: tones[tone] }}>{reputation.standing}</Text>
      </View>
      {guards ? <Text style={{ fontSize: fontSize.sm, fontWeight: "600", color: tones.warning }}>{GUARDS_ATTACK_NOTE}</Text> : null}
      {progress ? (
        <>
          <Text style={{ fontSize: fontSize.sm, fontVariant: ["tabular-nums"], color: colors.mutedForeground }}>{progress}</Text>
          <ProgressBar
            accessibilityLabel={reputation.name}
            completed={reputation.value}
            tone={BAR_TONE[tone]}
            total={reputation.max}
            valueText={progress}
          />
        </>
      ) : null}
    </View>
  );
}
