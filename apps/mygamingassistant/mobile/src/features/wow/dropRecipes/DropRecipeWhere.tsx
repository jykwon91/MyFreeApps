import { DROP_RECIPES_TEXT } from "@mygamingassistant/api-client/wow/data/dropRecipes/dropRecipesConfig";
import { hostileGroundLabel, levelRange, notAFarmLabel } from "@mygamingassistant/api-client/wow/food/recipeSources";
import { killsPerDrop } from "@mygamingassistant/api-client/wow/lib/dropRecipes/killsPerDrop";
import { RAID_NOTE } from "@mygamingassistant/api-client/wow/lib/itemPages/describeItem";
import type { DropRecipe } from "@mygamingassistant/api-client/wow/types/dropRecipes/dropRecipe";
import { INSTANCE_KIND } from "@mygamingassistant/api-client/wow/types/itemPages/instanceKind";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { SOURCE_ROWS_SHOWN } from "../../../constants/wowItems";
import { DROP_RECIPES_TEST_IDS } from "../../../constants/wowDropRecipes";
import CappedList from "../shared/CappedList";
import InstanceDropList from "../sources/InstanceDropList";
import MobRow from "../sources/MobRow";

interface DropRecipeWhereProps {
  recipe: DropRecipe;
  faction: PlayerFaction;
}

/**
 * Where to hunt it: the open-world mobs (spot, chance, odds), the dungeon and raid mobs, then a random drop's level range
 * with no farm spot. Directions and the website's map pins stay on the website.
 */
export default function DropRecipeWhere({ recipe, faction }: DropRecipeWhereProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { targets, instanceDrops, random } = recipe;
  const heading = { fontSize: fontSize.sm, fontWeight: "700" as const, color: colors.mutedForeground };
  return (
    <View style={{ gap: spacing.md }} testID={DROP_RECIPES_TEST_IDS.where}>
      {targets.length > 0 ? (
        <View style={{ gap: spacing.xs }}>
          <Text accessibilityRole="header" style={heading}>
            {DROP_RECIPES_TEXT.openWorldHeading}
          </Text>
          <CappedList
            items={targets}
            keyOf={(mob) => `${mob.name}-${mob.spot?.zoneId ?? 0}`}
            noun="mobs"
            preview={SOURCE_ROWS_SHOWN}
            renderItem={(mob) => (
              <MobRow mob={mob} note={notAFarmLabel(mob) || killsPerDrop(mob.chance)} warning={mob.spot ? hostileGroundLabel(mob.spot, faction) : ""} />
            )}
          />
          {recipe.moreTargets > 0 ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{DROP_RECIPES_TEXT.moreTargets(recipe.moreTargets)}</Text> : null}
        </View>
      ) : null}
      {instanceDrops.length > 0 ? (
        <View style={{ gap: spacing.xs }}>
          <Text accessibilityRole="header" style={heading}>
            {DROP_RECIPES_TEXT.instanceHeading}
          </Text>
          <InstanceDropList drops={instanceDrops} more={0} note={instanceDrops.some((drop) => drop.instance.kind === INSTANCE_KIND.raid) ? RAID_NOTE : ""} />
        </View>
      ) : null}
      {random ? (
        <Text style={{ fontSize: fontSize.md, color: colors.foreground }} testID={DROP_RECIPES_TEST_IDS.random}>
          {DROP_RECIPES_TEXT.random(random.mobs, levelRange(random.levels), random.zones)}
        </Text>
      ) : null}
    </View>
  );
}
