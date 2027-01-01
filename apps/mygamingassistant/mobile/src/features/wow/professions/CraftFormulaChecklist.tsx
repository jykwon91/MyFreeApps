import { formulaLearnLine, formulaName } from "@mygamingassistant/api-client/wow/crafting/formulaText";
import { CRAFT_PRICES_COPY } from "@mygamingassistant/api-client/wow/data/professions/crafting/craftPricesCopy";
import { itemIcon, recipeIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import type { CraftRecipe } from "@mygamingassistant/api-client/wow/types/crafting";
import type { CraftPlace } from "@mygamingassistant/api-client/wow/types/craftPlace";
import type { WowIcon } from "@mygamingassistant/api-client/wow/types/icons/wowIcon";
import type { WowIconFile } from "@mygamingassistant/api-client/wow/types/icons/wowIconFile";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PROFESSIONS_TEST_IDS, PROFESSION_ICON_SIZE } from "../../../constants/wowProfessions";
import CheckRow from "../checklists/CheckRow";
import GameIcon from "../shared/GameIcon";
import { useWowIconFileContext } from "../shared/wowIconFileContext";

interface CraftFormulaChecklistProps {
  formulas: readonly CraftRecipe[];
  known: ReadonlySet<number>;
  /** Patterns the guide's route already uses: counted as yours, can't be unticked. */
  assumed: ReadonlySet<number>;
  onToggle: (spell: number, known: boolean) => void;
  place: CraftPlace;
}

/** The Pattern / Formula item's own icon, as the name is the item's; else the recipe's. */
function formulaIcon(recipe: CraftRecipe, icons: WowIconFile | null): WowIcon | null {
  if (!icons) return null;
  if (recipe.learn.source !== "item") return recipeIcon(recipe, icons);
  return itemIcon(recipe.learn.itemId, icons);
}

/**
 * Patterns / Formulas (and quest / NPC recipes) you own, plus the ones the guide's own route uses. Only these join the cheapest route:
 * any other recipe you'd have to go and get isn't "cheapest" until you have it.
 */
export default function CraftFormulaChecklist({ formulas, known, assumed, onToggle, place }: CraftFormulaChecklistProps) {
  const { colors, spacing, fontSize } = useTheme();
  const icons = useWowIconFileContext();
  if (formulas.length === 0) return null;
  return (
    <View style={{ gap: spacing.xs }} testID={PROFESSIONS_TEST_IDS.formulas}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
        {CRAFT_PRICES_COPY.formulasTitle}
      </Text>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{CRAFT_PRICES_COPY.formulasNote}</Text>
      {formulas.map((recipe) => {
        const isAssumed = assumed.has(recipe.spell);
        return (
          <CheckRow
            hint={`${isAssumed ? CRAFT_PRICES_COPY.formulaInRoute : ""}${formulaLearnLine(recipe, place)}`}
            isChecked={known.has(recipe.spell) || isAssumed}
            isDisabled={isAssumed}
            key={recipe.spell}
            label={formulaName(recipe)}
            leading={<GameIcon icon={formulaIcon(recipe, icons)} kind="item" size={PROFESSION_ICON_SIZE} />}
            onToggle={() => onToggle(recipe.spell, !known.has(recipe.spell))}
          />
        );
      })}
    </View>
  );
}
