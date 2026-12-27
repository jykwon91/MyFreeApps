import { SPEC_NAME_FALLBACK } from "@mygamingassistant/api-client/wow/crafting/specNameMap";
import { effectText } from "@mygamingassistant/api-client/wow/crafting/craftEffect";
import { learnAt, skillColors, sourceUnknown } from "@mygamingassistant/api-client/wow/crafting/craftRoute";
import { learnText } from "@mygamingassistant/api-client/wow/crafting/learnText";
import type { PriceBook } from "@mygamingassistant/api-client/wow/crafting/matPrices";
import { recipeIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import type { CraftPlace } from "@mygamingassistant/api-client/wow/types/craftPlace";
import type { CraftingProfession, CraftRecipe, CraftRouteOptions, TrainerSkills } from "@mygamingassistant/api-client/wow/types/crafting";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PROFESSIONS_TEST_IDS, type RowState } from "../../../constants/wowProfessions";
import CraftReagentLines from "./CraftReagentLines";
import RecipeNameLink from "./RecipeNameLink";
import RouteRowFrame from "./RouteRowFrame";
import RouteRowHeading from "./RouteRowHeading";
import RecipeChips from "../shared/RecipeChips";
import SkillColorsLine from "../shared/SkillColorsLine";
import { useWowIconFileContext } from "../shared/wowIconFileContext";

interface CraftOptionsRowProps {
  step: CraftRouteOptions;
  recipes: readonly CraftRecipe[];
  trainerSkills: TrainerSkills;
  state: RowState;
  profession: CraftingProfession;
  professionLabel: string;
  place: CraftPlace;
  /** Specialization spell -> its name, for the chip on an option only one specialization can learn. */
  specNames: ReadonlyMap<number, string>;
  /** Say what each item does (Engineering). */
  showEffect: boolean;
  priceBook: PriceBook | null;
}

/** The end of the route, where several recipes could work: each with its skill range, materials and where to learn it. */
export default function CraftOptionsRow({ step, recipes, trainerSkills, state, profession, professionLabel, place, specNames, showEffect, priceBook }: CraftOptionsRowProps) {
  const icons = useWowIconFileContext();
  const { colors, spacing, radius, fontSize } = useTheme();
  const small = { fontSize: fontSize.sm, color: colors.mutedForeground };
  return (
    <RouteRowFrame state={state} testID={PROFESSIONS_TEST_IDS.options}>
      <RouteRowHeading confidence={step.confidence} range={`${step.from}–${step.to}`} state={state}>
        <Text style={{ flexShrink: 1, fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{step.title}</Text>
      </RouteRowHeading>
      <Text style={small}>{step.intro}</Text>
      {recipes.map((recipe, index) => {
        const effect = showEffect ? effectText(recipe, place.file, professionLabel) : null;
        return (
          <View key={recipe.spell} style={{ gap: spacing.xs, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border }}>
            <RecipeNameLink icon={icons ? recipeIcon(recipe, icons) : null} name={recipe.name} profession={profession} />
            <RecipeChips sourceUnknown={sourceUnknown(recipe)} spec={recipe.spec === undefined ? null : (specNames.get(recipe.spec) ?? SPEC_NAME_FALLBACK)} />
            {effect ? <Text style={small}>{effect}</Text> : null}
            <Text style={small}>{step.options[index].detail}</Text>
            <SkillColorsLine levels={skillColors(recipe)} />
            <CraftReagentLines place={place} priceBook={priceBook} professionLabel={professionLabel} reagents={recipe.reagents} />
            <Text style={{ fontSize: fontSize.sm, color: colors.foreground }}>{learnText(learnAt(recipe, trainerSkills), professionLabel)}</Text>
          </View>
        );
      })}
    </RouteRowFrame>
  );
}
