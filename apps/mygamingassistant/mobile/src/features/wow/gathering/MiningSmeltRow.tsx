import { sourceUnknown } from "@mygamingassistant/api-client/wow/crafting/craftRoute";
import { skillColors } from "@mygamingassistant/api-client/wow/crafting/craftRoute";
import { recipeIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import type { SmeltRecipe } from "@mygamingassistant/api-client/wow/types/crafting";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GATHERING_ICON_SIZE, GATHERING_MESSAGES, GATHERING_SMALL_ICON_SIZE } from "../../../constants/wowGathering";
import GameIcon from "../shared/GameIcon";
import GatheringItemName from "./GatheringItemName";
import { useGatheringIcons } from "./gatheringIconsContext";

interface MiningSmeltRowProps {
  recipe: SmeltRecipe;
  /** "at a Forge": where it is cast; "" for a camp item. */
  where: string;
}

/**
 * One smelt (or camp item): what it takes, where it is cast, its colours. A recipe Forever added that no Classic trainer
 * teaches says "Source unknown" and never a learn skill.
 */
export default function MiningSmeltRow({ recipe, where }: MiningSmeltRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const icons = useGatheringIcons();
  const colorsAt = skillColors(recipe);
  const muted = { fontSize: fontSize.sm, color: colors.mutedForeground };
  const unknown = sourceUnknown(recipe);
  return (
    <View accessible style={{ gap: spacing.xs }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <GameIcon icon={icons ? recipeIcon(recipe, icons) : null} kind="recipe" size={GATHERING_ICON_SIZE} />
        <Text style={{ flexShrink: 1, fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{recipe.name}</Text>
      </View>
      {recipe.reagents.map((reagent) => (
        <GatheringItemName itemId={reagent.id} key={reagent.name} name={`${reagent.count} × ${reagent.name}`} size={GATHERING_SMALL_ICON_SIZE} />
      ))}
      <Text style={muted}>{[where, unknown ? "Source unknown" : GATHERING_MESSAGES.learnAt(recipe.skill)].filter(Boolean).join(" · ")}</Text>
      <Text style={muted}>
        Yellow {colorsAt.yellow} · Green {colorsAt.green} · Gray {colorsAt.grey}
      </Text>
    </View>
  );
}
