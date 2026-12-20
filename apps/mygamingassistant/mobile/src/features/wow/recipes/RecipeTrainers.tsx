import { useTrainerNpcSpells } from "@mygamingassistant/api-client/wow/hooks/useTrainerNpcSpells";
import { recipeRank, trainersTeaching } from "@mygamingassistant/api-client/wow/lib/recipes/recipeTrainers";
import type { CraftingProfession } from "@mygamingassistant/api-client/wow/types/crafting";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { View } from "react-native";
import { RECIPES_TEST_IDS } from "../../../constants/wowRecipes";
import RankTrainer from "../shared/RankTrainer";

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
  const npcSpells = useTrainerNpcSpells();
  const rank = recipeRank(profession, skill);
  const map = npcSpells.status === "ready" ? npcSpells.data[profession] : null;
  const trainers = rank.trainers.kind === "list" ? trainersTeaching(rank.trainers.trainers[faction], spell, map) : undefined;
  return (
    <View testID={RECIPES_TEST_IDS.trainers}>
      <RankTrainer faction={faction} professionLabel={professionLabel} rank={rank} trainers={trainers} zoneId={zoneId} />
    </View>
  );
}
