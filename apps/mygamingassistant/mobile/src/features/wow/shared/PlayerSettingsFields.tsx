import { PLAYER_SETTINGS_COPY } from "@mygamingassistant/api-client/wow/data/character/playerSettingsCopy";
import { findClass } from "@mygamingassistant/api-client/wow/data/classes";
import { usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { useTheme } from "@platform/mobile";
import { AccessibilityInfo, View } from "react-native";
import { CLASS_PICKER_OPTIONS } from "./classPickerOptions";
import FactionSwitch from "./FactionSwitch";
import OptionPickerField from "./OptionPickerField";
import PlayerLevelField from "./PlayerLevelField";

/**
 * Faction, class and level, saved on the phone the moment each is chosen: the fields show the value, so there is no
 * toast. A level is saved when the field is left, never on the way to it: a 6 typed on the way to a 60 would
 * otherwise count as the player's own level over the selected character's.
 */
interface PlayerSettingsFieldsProps {
  /** Left out by a page that has no use for the level. */
  withLevel?: boolean;
}

export default function PlayerSettingsFields({ withLevel = true }: PlayerSettingsFieldsProps) {
  const { spacing } = useTheme();
  const [settings, update] = usePlayerSettings();
  const say = (message: string) => AccessibilityInfo.announceForAccessibility(message);
  return (
    <View style={{ gap: spacing.md }}>
      <FactionSwitch />
      <OptionPickerField
        label={PLAYER_SETTINGS_COPY.classLabel}
        onChange={(classId) => {
          update({ classId });
          say(PLAYER_SETTINGS_COPY.classSet(findClass(classId)?.name ?? classId));
        }}
        options={CLASS_PICKER_OPTIONS}
        value={settings.classId}
      />
      {withLevel ? <PlayerLevelField /> : null}
    </View>
  );
}
