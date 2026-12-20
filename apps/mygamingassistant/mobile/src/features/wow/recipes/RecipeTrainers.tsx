import { useTrainerNpcSpells } from "@mygamingassistant/api-client/wow/hooks/useTrainerNpcSpells";
import { recipeRank, trainersTeaching } from "@mygamingassistant/api-client/wow/lib/recipes/recipeTrainers";
import type { CraftingProfession } from "@mygamingassistant/api-client/wow/types/crafting";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { RANK_COPY } from "../../../constants/wowRank";
import { RECIPES_TEST_IDS } from "../../../constants/wowRecipes";
import RankErrand from "../shared/RankErrand";
import RankTrainerList from "../shared/RankTrainerList";

interface RecipeTrainersProps {
  profession: CraftingProfession;
  professionLabel: string;
  spell: number;
  skill: number;
  faction: PlayerFaction;
  zoneId: number | null;
}

/** Who teaches a trainer recipe to your faction: the listed trainers that have its spell, or the one NPC, dungeon or quest that gives the rank. */
export default function RecipeTrainers({ profession, professionLabel, spell, skill, faction, zoneId }: RecipeTrainersProps) {
  const { colors, fontSize } = useTheme();
  const npcSpells = useTrainerNpcSpells();
  const rank = recipeRank(profession, skill);
  const t = rank.trainers;
  if (t.kind === "list") {
    const map = npcSpells.status === "ready" ? npcSpells.data[profession] : null;
    return (
      <View testID={RECIPES_TEST_IDS.trainers}>
        <RankTrainerList label={`${rank.name} ${professionLabel}`} trainers={trainersTeaching(t.trainers[faction], spell, map)} zoneId={zoneId} />
      </View>
    );
  }
  if (t.kind === "book") {
    return <RankErrand npc={t.vendors[faction]} text={RANK_COPY.buy(t.book, t.price)} trip={t.trip[faction]} />;
  }
  if (t.kind === "quest") {
    return <RankErrand detail={t.detail[faction]} npc={t.givers[faction]} text={RANK_COPY.quest(t.quest)} trip={t.trip[faction]} />;
  }
  return (
    <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>
      {RANK_COPY.dungeon(t.name, t.dungeon, t.detail)}
    </Text>
  );
}
