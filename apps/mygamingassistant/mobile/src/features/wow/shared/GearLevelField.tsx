import { PLAYER_SETTINGS_COPY } from "@mygamingassistant/api-client/wow/data/character/playerSettingsCopy";
import { levelCap, playerLevel } from "@mygamingassistant/api-client/wow/data/levelCap";
import { AccessibilityInfo } from "react-native";
import NumberField from "../../../components/NumberField";

interface GearLevelFieldProps {
  label: string;
  level: number | null;
  /** The level, kept to the cap; null when cleared. Told once the field is left, with the change read out. */
  onLevel: (level: number | null) => void;
}

/** The level a page's gear and plans are for, committed when the field is left; the change is read out, since nothing else says it took. */
export default function GearLevelField({ label, level, onLevel }: GearLevelFieldProps) {
  const cap = levelCap();
  return (
    <NumberField
      commitOn="end"
      hint={PLAYER_SETTINGS_COPY.levelHint(cap)}
      invalidMessage={PLAYER_SETTINGS_COPY.levelInvalid(cap)}
      label={label}
      max={cap}
      min={1}
      onChange={(next) => {
        const kept = playerLevel(next);
        onLevel(kept);
        AccessibilityInfo.announceForAccessibility(PLAYER_SETTINGS_COPY.levelSet(kept));
      }}
      value={level}
    />
  );
}
