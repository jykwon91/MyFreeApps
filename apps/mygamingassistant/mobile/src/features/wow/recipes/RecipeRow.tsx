import { RECIPE_PROFESSION_LABELS } from "@mygamingassistant/api-client/wow/data/recipes/recipesConfig";
import { itemIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import { learnSummary } from "@mygamingassistant/api-client/wow/lib/recipes/learnSummary";
import type { WowIconFile } from "@mygamingassistant/api-client/wow/types/icons/wowIconFile";
import type { RecipeMatch } from "@mygamingassistant/api-client/wow/types/recipes/recipeMatch";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { CollapsibleHeader, useTheme } from "@platform/mobile";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import ChevronUp from "lucide-react-native/icons/chevron-up";
import { memo, useState } from "react";
import { Text, View } from "react-native";
import { CHARACTER_CHEVRON_SIZE } from "../../../constants/wowCharacter";
import { RECIPE_ICON_SIZE, RECIPES_MESSAGES, RECIPES_TEST_IDS } from "../../../constants/wowRecipes";
import { recipeRowLabel } from "../../../utils/recipeRowLabel";
import GameIcon from "../shared/GameIcon";
import RecipeChips from "../shared/RecipeChips";
import RecipeDetail from "./RecipeDetail";
import RecipeReagents from "./RecipeReagents";

interface RecipeRowProps {
  match: RecipeMatch;
  icons: WowIconFile | null;
  faction: PlayerFaction;
  zoneId: number | null;
  level: number | null;
  /** Starts open: a recipe link landed here and the search names this recipe exactly. */
  defaultOpen: boolean;
}

/**
 * One recipe. Closed: its icon and name, the profession and skill with how you get it, the ingredient that matched when the search
 * didn't hit the name, and what goes in. Open: what it makes, what a craft costs, its skill colours and where to learn it. The
 * open part is made only once it is open.
 */
function RecipeRow({ match, icons, faction, zoneId, level, defaultOpen }: RecipeRowProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const { entry, viaReagent } = match;
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const label = RECIPE_PROFESSION_LABELS[entry.profession];
  const summary = learnSummary(entry);
  const count = entry.makes && entry.makes.count > 1 ? ` ×${entry.makes.count}` : "";
  const Chevron = isOpen ? ChevronUp : ChevronDown;
  const makesIcon = entry.icon ?? (entry.makes && icons ? itemIcon(entry.makes.id, icons) : null);
  return (
    <View style={{ marginBottom: spacing.md }}>
      <View
        style={{ borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}
        testID={RECIPES_TEST_IDS.row}
      >
        <CollapsibleHeader
          action={<Chevron color={colors.mutedForeground} size={CHARACTER_CHEVRON_SIZE} />}
          actionHint={RECIPES_MESSAGES.openHint}
          actionLabel={recipeRowLabel(match)}
          below={
            <View style={{ gap: spacing.xs }}>
              <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }} testID={RECIPES_TEST_IDS.learnSummary}>
                {label} {entry.skill}
                {summary ? ` · ${summary}` : ""}
              </Text>
              {viaReagent ? (
                <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>
                  {RECIPES_MESSAGES.uses} {viaReagent}
                </Text>
              ) : null}
              <RecipeChips sourceUnknown={entry.sourceUnknown} spec={entry.spec} />
              <RecipeReagents icons={icons} reagents={entry.reagents} />
            </View>
          }
          isOpen={isOpen}
          leading={<GameIcon icon={makesIcon} kind="recipe" size={RECIPE_ICON_SIZE} />}
          onToggle={() => setIsOpen(!isOpen)}
          style={{ padding: spacing.md }}
          title={`${entry.name}${count}`}
        />
        {isOpen ? (
          <View style={{ gap: spacing.md, padding: spacing.md, borderTopWidth: 1, borderColor: colors.border }} testID={RECIPES_TEST_IDS.detail}>
            <RecipeDetail entry={entry} faction={faction} icons={icons} level={level} zoneId={zoneId} />
          </View>
        ) : null}
      </View>
    </View>
  );
}

export default memo(RecipeRow);
