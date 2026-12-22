import { FARM_TEXT } from "@mygamingassistant/api-client/wow/data/farm/farmConfig";
import { useCharacterReset } from "@mygamingassistant/api-client/wow/hooks/useCharacterReset";
import { usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { SwitchRow, useAnnouncement, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Text, View } from "react-native";
import { FARM_ANNOUNCE_DELAY_MS, FARM_MESSAGES, FARM_TEST_IDS } from "../../../constants/wowFarm";
import FactionSwitch from "../shared/FactionSwitch";
import PlayerLevelField from "../shared/PlayerLevelField";
import UseCharacterReset from "../shared/UseCharacterReset";

interface FarmPlayerCardProps {
  fitsOnly: boolean;
  onFitsOnly: (next: boolean) => void;
}

/** Whose vendors and which levels the page is for: faction, level, and "only mobs I can farm at my level" once there is a level. */
export default function FarmPlayerCard({ fitsOnly, onFitsOnly }: FarmPlayerCardProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const [{ level }] = usePlayerSettings();
  const characterDefault = useCharacterReset();
  const [changes, setChanges] = useState(0);
  // The list under the switch changes without a word; it is read out once the taps stop, never when the screen opens. A level edited while the switch is on changes
  // the list too, so it is read out again with the new level (typing waits out the same delay).
  useAnnouncement(changes > 0 && level !== null ? (fitsOnly ? FARM_MESSAGES.fitsOn(level) : FARM_MESSAGES.fitsOff) : undefined, "polite", {
    delayMs: FARM_ANNOUNCE_DELAY_MS,
    repeatKey: changes,
  });
  return (
    <View style={{ gap: spacing.md, padding: spacing.lg, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={FARM_TEST_IDS.player}>
      <FactionSwitch />
      <PlayerLevelField label={FARM_MESSAGES.levelLabel} />
      <UseCharacterReset state={characterDefault} />
      {level === null ? (
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{FARM_TEXT.levelHint}</Text>
      ) : (
        <SwitchRow
          label={FARM_TEXT.fitsLevel}
          onValueChange={(next) => {
            setChanges((count) => count + 1);
            onFitsOnly(next);
          }}
          value={fitsOnly}
        />
      )}
    </View>
  );
}
