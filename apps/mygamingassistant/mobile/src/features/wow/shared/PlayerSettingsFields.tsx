import { PLAYER_SETTINGS_COPY } from "@mygamingassistant/api-client/wow/data/character/playerSettingsCopy";
import { WOW_CLASSES, findClass } from "@mygamingassistant/api-client/wow/data/classes";
import { usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { classIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";
import { useTheme } from "@platform/mobile";
import { AccessibilityInfo, View } from "react-native";
import { OPTION_CLASS_ICON_SIZE } from "../../../constants/classChips";
import FactionSwitch from "./FactionSwitch";
import GameIcon from "./GameIcon";
import OptionPickerField from "./OptionPickerField";
import PlayerLevelField from "./PlayerLevelField";

const CLASS_OPTIONS = WOW_CLASSES.map((c) => ({
  value: c.id,
  label: c.name,
  leading: <GameIcon icon={classIcon(c.id)} size={OPTION_CLASS_ICON_SIZE} />,
}));

/**
 * Faction, class and level, saved on the phone the moment each is chosen: the fields show the value, so there is no
 * toast. A level is saved when the field is left, never on the way to it: a 6 typed on the way to a 60 would
 * otherwise count as the player's own level over the selected character's.
 */
export default function PlayerSettingsFields() {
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
        options={CLASS_OPTIONS}
        value={settings.classId}
      />
      <PlayerLevelField />
    </View>
  );
}
