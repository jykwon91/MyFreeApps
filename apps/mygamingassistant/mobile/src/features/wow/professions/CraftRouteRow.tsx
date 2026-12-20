import { skillColors, sourceUnknown } from "@mygamingassistant/api-client/wow/crafting/craftRoute";
import { effectText } from "@mygamingassistant/api-client/wow/crafting/craftEffect";
import { learnText } from "@mygamingassistant/api-client/wow/crafting/learnText";
import type { PriceBook } from "@mygamingassistant/api-client/wow/crafting/matPrices";
import { rowCostText } from "@mygamingassistant/api-client/wow/crafting/rowCostText";
import { recipeIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import type { CraftingFile, CraftingProfession, ResolvedCraftStep } from "@mygamingassistant/api-client/wow/types/crafting";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PROFESSIONS_MESSAGES, type RowState } from "../../../constants/wowProfessions";
import CraftReagentLines from "./CraftReagentLines";
import RecipeNameLink from "./RecipeNameLink";
import RouteRowFrame from "./RouteRowFrame";
import RouteRowHeading from "./RouteRowHeading";
import SkillColorsLine from "../shared/SkillColorsLine";
import { useWowIconFileContext } from "../shared/wowIconFileContext";


interface CraftRouteRowProps {
  entry: ResolvedCraftStep;
  state: RowState;
  /** It makes a tool later rows need (a runed rod). */
  makesTool: boolean;
  /** Say what the item does under its name (Engineering). */
  showEffect: boolean;
  profession: CraftingProfession;
  professionLabel: string;
  file: Pick<CraftingFile, "recipes">;
  priceBook: PriceBook | null;
}

/** One recipe on the route: skill range and name, what it does, when it changes colour, how many to make and from what, where to learn it and what it costs. */
export default function CraftRouteRow({ entry, state, makesTool, showEffect, profession, professionLabel, file, priceBook }: CraftRouteRowProps) {
  const { colors, fontSize } = useTheme();
  const icons = useWowIconFileContext();
  const { step, recipe, crafts, learn } = entry;
  const effect = showEffect ? effectText(recipe, file, professionLabel) : null;
  // Rows below your skill are history: what they cost no longer matters.
  const cost = state === "done" ? null : rowCostText(entry);
  const small = { fontSize: fontSize.sm, color: colors.mutedForeground };
  const label = { ...small, fontWeight: "600" as const };
  return (
    <RouteRowFrame state={state}>
      <RouteRowHeading confidence={step.confidence} range={`${step.from}–${step.to}`} state={state}>
        <RecipeNameLink icon={icons ? recipeIcon(recipe, icons) : null} name={recipe.name} profession={profession} />
      </RouteRowHeading>
      {sourceUnknown(recipe) ? <Text style={small}>{PROFESSIONS_MESSAGES.sourceUnknown}</Text> : null}
      {effect ? <Text style={small}>{effect}</Text> : null}
      <SkillColorsLine levels={skillColors(recipe)} />
      <Text style={{ fontSize: fontSize.sm, color: colors.foreground }}>
        {`${PROFESSIONS_MESSAGES.makeAbout} `}
        <Text style={{ fontWeight: "600" }}>{crafts}</Text>
      </Text>
      <View>
        <Text style={label}>{crafts > 1 ? PROFESSIONS_MESSAGES.materialsInAll : PROFESSIONS_MESSAGES.eachCraftTakes}</Text>
        <CraftReagentLines crafts={crafts} priceBook={priceBook} reagents={recipe.reagents} />
      </View>
      <View>
        <Text style={label}>{PROFESSIONS_MESSAGES.learn}</Text>
        <Text style={{ fontSize: fontSize.sm, color: colors.foreground }}>{learnText(learn, professionLabel)}</Text>
      </View>
      {cost ? (
        <Text style={{ fontSize: fontSize.sm, fontWeight: cost.kind === "cost" ? "600" : "400", color: cost.kind === "cost" ? colors.foreground : colors.mutedForeground }}>
          {cost.kind === "cost" ? PROFESSIONS_MESSAGES.expectedCost(cost.text) : cost.text}
        </Text>
      ) : null}
      {makesTool ? <Text style={{ ...small, color: colors.foreground, fontWeight: "600" }}>{PROFESSIONS_MESSAGES.toolMake}</Text> : null}
      {recipe.tool ? <Text style={small}>{PROFESSIONS_MESSAGES.needsTool(recipe.tool.name)}</Text> : null}
      {step.note ? <Text style={small}>{step.note}</Text> : null}
    </RouteRowFrame>
  );
}
