import { PLAYER_FACTION_OPTIONS } from "@mygamingassistant/api-client/wow/data/playerFactionOptions";
import { PLAYER_SETTINGS_COPY } from "@mygamingassistant/api-client/wow/data/character/playerSettingsCopy";
import { WOW_CLASSES, findClass } from "@mygamingassistant/api-client/wow/data/classes";
import { levelCap } from "@mygamingassistant/api-client/wow/data/levelCap";
import { usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { classIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";
import { SegmentedControl, useTheme } from "@platform/mobile";
import { AccessibilityInfo, Text, View } from "react-native";
import NumberField from "../../../components/NumberField";
import { OPTION_CLASS_ICON_SIZE } from "../../../constants/classChips";
import GameIcon from "./GameIcon";
import OptionPickerField from "./OptionPickerField";

const FACTION_SEGMENTS = PLAYER_FACTION_OPTIONS.map((option) => ({ value: option.id, label: option.label }));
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
  const { colors, spacing, fontSize } = useTheme();
  const [settings, update] = usePlayerSettings();
  const cap = levelCap();
  const say = (message: string) => AccessibilityInfo.announceForAccessibility(message);
  return (
    <View style={{ gap: spacing.md }}>
      <View style={{ gap: spacing.xs }}>
        <Text accessibilityElementsHidden importantForAccessibility="no" style={{ fontSize: fontSize.sm, fontWeight: "500", color: colors.foreground }}>
          {PLAYER_SETTINGS_COPY.faction}
        </Text>
        <SegmentedControl
          accessibilityLabel={PLAYER_SETTINGS_COPY.faction}
          // No announcement: the radio says it is selected itself.
          onChange={(faction) => update({ faction })}
          role="radio"
          segments={FACTION_SEGMENTS}
          value={settings.faction}
        />
      </View>
      <OptionPickerField
        label={PLAYER_SETTINGS_COPY.classLabel}
        onChange={(classId) => {
          update({ classId });
          say(PLAYER_SETTINGS_COPY.classSet(findClass(classId)?.name ?? classId));
        }}
        options={CLASS_OPTIONS}
        value={settings.classId}
      />
      <NumberField
        commitOn="end"
        hint={PLAYER_SETTINGS_COPY.levelHint(cap)}
        invalidMessage={PLAYER_SETTINGS_COPY.levelInvalid(cap)}
        label={PLAYER_SETTINGS_COPY.level}
        max={cap}
        min={1}
        onChange={(level) => {
          update({ level });
          say(PLAYER_SETTINGS_COPY.levelSet(level));
        }}
        value={settings.level}
      />
    </View>
  );
}
