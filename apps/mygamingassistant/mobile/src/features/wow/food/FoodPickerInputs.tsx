import { PLAYER_SETTINGS_COPY } from "@mygamingassistant/api-client/wow/data/character/playerSettingsCopy";
import { findClass, LEVELING_SPEC_ID } from "@mygamingassistant/api-client/wow/data/classes";
import { levelCap, playerLevel } from "@mygamingassistant/api-client/wow/data/levelCap";
import { FOOD_ACTIVITIES } from "@mygamingassistant/api-client/wow/food/foodActivities";
import { MAX_COOKING_SKILL, type FoodPickerSettings } from "@mygamingassistant/api-client/wow/hooks/useFoodPickerSettings";
import type { CharacterDefaultState } from "@mygamingassistant/api-client/wow/types/character/characterDefaultState";
import { useLargeText, useTheme } from "@platform/mobile";
import { View } from "react-native";
import NumberField from "../../../components/NumberField";
import { FOOD_MESSAGES, FOOD_TEST_IDS } from "../../../constants/wowFood";
import { CLASS_PICKER_OPTIONS } from "../shared/classPickerOptions";
import OptionPickerField from "../shared/OptionPickerField";
import UseCharacterReset from "../shared/UseCharacterReset";

interface FoodPickerInputsProps {
  settings: FoodPickerSettings;
  onChange: (patch: Partial<FoodPickerSettings>) => void;
  /** The selected character, whose level, class and Cooking the question starts from; null with none. */
  characterDefault: CharacterDefaultState | null;
}

const ACTIVITY_OPTIONS = FOOD_ACTIVITIES.map((activity) => ({ value: activity.id, label: activity.label }));

/** Level (yours or anyone's), class, spec, Cooking skill and what you're doing. */
export default function FoodPickerInputs({ settings, onChange, characterDefault }: FoodPickerInputsProps) {
  const { colors, spacing, radius } = useTheme();
  const isLargeText = useLargeText();
  const specOptions = [
    { value: LEVELING_SPEC_ID, label: FOOD_MESSAGES.anySpec },
    ...(findClass(settings.classId)?.specs ?? []).map((spec) => ({ value: spec.id, label: spec.name })),
  ];
  // Side by side, unless large text needs the width for each.
  const half = isLargeText ? undefined : { flex: 1 };
  return (
    <View style={{ gap: spacing.md, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={FOOD_TEST_IDS.inputs}>
      <UseCharacterReset state={characterDefault} />
      <View style={{ flexDirection: isLargeText ? "column" : "row", alignItems: isLargeText ? "stretch" : "flex-start", gap: spacing.md }}>
        <View style={half}>
          <NumberField
            invalidMessage={PLAYER_SETTINGS_COPY.levelInvalid(levelCap())}
            label={FOOD_MESSAGES.levelLabel}
            max={levelCap()}
            min={1}
            onChange={(level) => onChange({ level: playerLevel(level) })}
            value={settings.level}
          />
        </View>
        <View style={half}>
          <NumberField
            hint={FOOD_MESSAGES.skillHint}
            label={FOOD_MESSAGES.skillLabel}
            max={MAX_COOKING_SKILL}
            min={1}
            onChange={(cookingSkill) => onChange({ cookingSkill })}
            value={settings.cookingSkill}
          />
        </View>
      </View>
      <OptionPickerField label={FOOD_MESSAGES.classLabel} onChange={(classId) => onChange({ classId })} options={CLASS_PICKER_OPTIONS} value={settings.classId} />
      <OptionPickerField label={FOOD_MESSAGES.specLabel} onChange={(specId) => onChange({ specId })} options={specOptions} value={settings.specId} />
      <OptionPickerField label={FOOD_MESSAGES.activityLabel} onChange={(activity) => onChange({ activity })} options={ACTIVITY_OPTIONS} value={settings.activity} />
    </View>
  );
}
