import { PLAYER_SETTINGS_COPY } from "@mygamingassistant/api-client/wow/data/character/playerSettingsCopy";
import { levelCap } from "@mygamingassistant/api-client/wow/data/levelCap";
import { usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { AccessibilityInfo } from "react-native";
import NumberField from "../../../components/NumberField";

interface PlayerLevelFieldProps {
  /** The field's name, where the page's own wording fits better than "Level (optional)". */
  label?: string;
  hint?: string;
  /** Counted up when the page's filters are cleared, so text typed and refused is dropped too. */
  clearToken?: number;
  /** Told when a level has been saved (or cleared), for a page whose list follows it. */
  onCommitted?: () => void;
}

/**
 * The player's level, saved on the phone when the field is left, never on the way to it: a 6 typed on the way to a 60 would
 * otherwise count as the player's own level over the selected character's. Limited to the level cap, which is all the saved
 * settings take. Used by the hub's settings card and by Rares and Trainers.
 */
export default function PlayerLevelField({ label = PLAYER_SETTINGS_COPY.level, hint, clearToken, onCommitted }: PlayerLevelFieldProps) {
  const [{ level }, update] = usePlayerSettings();
  const cap = levelCap();
  return (
    <NumberField
      clearToken={clearToken}
      commitOn="end"
      hint={hint ?? PLAYER_SETTINGS_COPY.levelHint(cap)}
      invalidMessage={PLAYER_SETTINGS_COPY.levelInvalid(cap)}
      label={label}
      max={cap}
      min={1}
      onChange={(next) => {
        update({ level: next });
        AccessibilityInfo.announceForAccessibility(PLAYER_SETTINGS_COPY.levelSet(next));
        onCommitted?.();
      }}
      value={level}
    />
  );
}
