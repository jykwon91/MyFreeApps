import type { GuideProfession } from "@mygamingassistant/api-client/wow/data/professions/professionPicker";
import { TWO_PROFESSIONS_NOTE } from "@mygamingassistant/api-client/wow/data/professions/professionPicker";
import { professionIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import { pickerGroups } from "@mygamingassistant/api-client/wow/lib/professions/pickerGroups";
import { ChipButton, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PROFESSION_CHIP_ICON_SIZE, PROFESSIONS_MESSAGES, PROFESSIONS_TEST_IDS } from "../../../constants/wowProfessions";
import GameIcon from "../shared/GameIcon";
import { useWowIconFileContext } from "../shared/wowIconFileContext";

interface ProfessionPickerProps {
  value: GuideProfession;
  onChange: (profession: GuideProfession) => void;
  /** The selected character's professions: listed first, in their own group. */
  mine: readonly GuideProfession[];
}

/** One choice across labelled groups (the character's own first, then crafting, gathering, secondary), each chip with its in-game icon. */
export default function ProfessionPicker({ value, onChange, mine }: ProfessionPickerProps) {
  const { colors, spacing, fontSize } = useTheme();
  const icons = useWowIconFileContext();
  return (
    <View style={{ gap: spacing.md }} testID={PROFESSIONS_TEST_IDS.picker}>
      {pickerGroups(mine).map((group) => (
        <View key={group.label} style={{ gap: spacing.sm }}>
          <Text accessibilityRole="header" style={{ fontSize: fontSize.sm, fontWeight: "600", color: colors.mutedForeground }}>
            {group.label}
          </Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {group.options.map((option) => (
              <ChipButton
                accessibilityLabel={PROFESSIONS_MESSAGES.pickerLabel(group.label, option.label)}
                icon={<GameIcon icon={icons ? professionIcon(option.id, icons) : null} kind="profession" size={PROFESSION_CHIP_ICON_SIZE} />}
                isChecked={option.id === value}
                isSingleChoice
                key={option.id}
                label={option.label}
                onPress={() => onChange(option.id)}
              />
            ))}
          </View>
        </View>
      ))}
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{TWO_PROFESSIONS_NOTE}</Text>
    </View>
  );
}
