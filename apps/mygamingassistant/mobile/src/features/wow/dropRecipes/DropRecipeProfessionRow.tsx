import { DROP_RECIPE_PROFESSIONS, DROP_RECIPE_SORT_LABELS } from "@mygamingassistant/api-client/wow/data/dropRecipes/dropRecipesConfig";
import { RECIPE_PROFESSION_LABELS } from "@mygamingassistant/api-client/wow/data/recipes/recipesConfig";
import { professionIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import type { CraftingProfession } from "@mygamingassistant/api-client/wow/types/crafting";
import type { DropRecipeFilters } from "@mygamingassistant/api-client/wow/types/dropRecipes/dropRecipeFilters";
import { DROP_RECIPE_SORT, type DropRecipeSort } from "@mygamingassistant/api-client/wow/types/dropRecipes/dropRecipeSort";
import type { WowIconFile } from "@mygamingassistant/api-client/wow/types/icons/wowIconFile";
import { SegmentedControl, useTheme } from "@platform/mobile";
import { useMemo } from "react";
import { Text, View } from "react-native";
import { DROP_RECIPE_OPTION_ICON_SIZE, DROP_RECIPES_MESSAGES, DROP_RECIPES_TEST_IDS } from "../../../constants/wowDropRecipes";
import GameIcon from "../shared/GameIcon";
import OptionPickerField from "../shared/OptionPickerField";

const SORT_SEGMENTS = Object.values(DROP_RECIPE_SORT).map((sort) => ({
  value: sort,
  label: DROP_RECIPE_SORT_LABELS[sort],
  accessibilityLabel: `${DROP_RECIPES_MESSAGES.sort} ${DROP_RECIPE_SORT_LABELS[sort]}`,
}));

interface DropRecipeProfessionRowProps {
  filters: DropRecipeFilters;
  /** The professions that have any drop-only recipe. */
  professions: readonly CraftingProfession[];
  icons: WowIconFile | null;
  onChange: (patch: Partial<DropRecipeFilters>) => void;
}

/** "Profession: Enchanting" (opens the seven in a sheet, each with its in-game icon), and the order: by skill, or best odds first. */
export default function DropRecipeProfessionRow({ filters, professions, icons, onChange }: DropRecipeProfessionRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const options = useMemo(
    () =>
      DROP_RECIPE_PROFESSIONS.filter((profession) => professions.includes(profession)).map((profession) => ({
        value: profession,
        label: RECIPE_PROFESSION_LABELS[profession],
        leading: <GameIcon icon={icons ? professionIcon(profession, icons) : null} kind="profession" size={DROP_RECIPE_OPTION_ICON_SIZE} />,
      })),
    [professions, icons],
  );
  return (
    <View style={{ gap: spacing.md }}>
      <View testID={DROP_RECIPES_TEST_IDS.profession}>
        <OptionPickerField label={DROP_RECIPES_MESSAGES.profession} onChange={(profession) => onChange({ profession })} options={options} value={filters.profession} />
      </View>
      <View style={{ gap: spacing.xs }} testID={DROP_RECIPES_TEST_IDS.sort}>
        <Text accessibilityElementsHidden importantForAccessibility="no" style={{ fontSize: fontSize.sm, fontWeight: "600", color: colors.mutedForeground }}>
          {DROP_RECIPES_MESSAGES.sort}
        </Text>
        <SegmentedControl
          accessibilityLabel={DROP_RECIPES_MESSAGES.sort}
          onChange={(sort: DropRecipeSort) => onChange({ sort })}
          role="radio"
          segments={SORT_SEGMENTS}
          value={filters.sort}
        />
      </View>
    </View>
  );
}
