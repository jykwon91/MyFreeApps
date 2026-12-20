import { RANK_RECIPES_COPY } from "@mygamingassistant/api-client/wow/data/trainers/trainersConfig";
import type { RankTrainer } from "@mygamingassistant/api-client/wow/data/professions/rankTrainerTypes";
import { useRecipeLookup } from "@mygamingassistant/api-client/wow/hooks/useRecipeLookup";
import { useTrainerNpcSpells } from "@mygamingassistant/api-client/wow/hooks/useTrainerNpcSpells";
import { rankMarkedSuffix } from "@mygamingassistant/api-client/wow/lib/trainers/markedSummary";
import { markTrainerRecipes } from "@mygamingassistant/api-client/wow/lib/trainers/markTrainerRecipes";
import { rankRecipes } from "@mygamingassistant/api-client/wow/lib/trainers/rankRecipes";
import { recipeOnlyFrom } from "@mygamingassistant/api-client/wow/lib/trainers/recipeOnlyFrom";
import type { CraftingProfession } from "@mygamingassistant/api-client/wow/types/crafting";
import type { ProfessionRankStep } from "@mygamingassistant/api-client/wow/types/trainers/professionRankStep";
import type { RecipeMarks } from "@mygamingassistant/api-client/wow/types/trainers/recipeMarks";
import { SectionError } from "@platform/mobile";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { TRAINER_TEST_IDS, TRAINERS_MESSAGES } from "../../../constants/wowTrainers";
import TextLink from "../shared/TextLink";
import RecipeOnlyFromLine from "./RecipeOnlyFromLine";
import TrainerRecipeRow from "./TrainerRecipeRow";

interface RankRecipesProps {
  rankName: string;
  profession: CraftingProfession;
  /** Every rank of the profession, in order: where one rank's recipes end and the next's begin. */
  steps: readonly ProfessionRankStep[];
  /** Your faction's trainers of this profession, to say who teaches a recipe only one or two of them do. */
  trainers: readonly RankTrainer[];
  factionLabel: string;
  /** Your character, to mark each recipe Known / Can learn / Needs; null leaves them unmarked. */
  marks: RecipeMarks | null;
}

/**
 * "What Journeyman teaches · 18 recipes": opens every recipe its trainers teach, with skill and cost.
 * Mounted only for crafting professions, so only they load the trainer lists and the recipe book.
 */
export default function RankRecipes({ rankName, profession, steps, trainers, factionLabel, marks }: RankRecipesProps) {
  const [isOpen, setIsOpen] = useState(false);
  const npcSpells = useTrainerNpcSpells();
  const lookup = useRecipeLookup();
  const spells = npcSpells.status === "ready" ? npcSpells.data : null;
  const rows = useMemo(
    () => (spells && lookup ? markTrainerRecipes(rankRecipes(profession, steps, spells[profession], lookup).get(rankName) ?? [], marks) : null),
    [spells, lookup, profession, steps, rankName, marks],
  );
  if (npcSpells.status === "error") {
    return <SectionError isRetrying={false} message={RANK_RECIPES_COPY.error} onRetry={npcSpells.retry} retryLabel={TRAINERS_MESSAGES.retry} retryingLabel={TRAINERS_MESSAGES.retrying} />;
  }
  if (rows && rows.length === 0) return null;
  const label = rows ? RANK_RECIPES_COPY.toggle(rankName, rows.length) + rankMarkedSuffix(rows, marks !== null) : RANK_RECIPES_COPY.loading(rankName);
  return (
    <View testID={TRAINER_TEST_IDS.rankRecipes}>
      <TextLink isExpanded={isOpen} isMuted={!rows} label={label} onPress={() => rows && setIsOpen((open) => !open)} />
      {isOpen && rows ? (
        <View accessibilityLabel={RANK_RECIPES_COPY.listLabel(rankName)}>
          {rows.map((row) => {
            const teachers = spells ? recipeOnlyFrom(row.spell, spells[profession], trainers, RANK_RECIPES_COPY.onlyFromMax) : null;
            return <TrainerRecipeRow footer={teachers ? <RecipeOnlyFromLine factionLabel={factionLabel} teachers={teachers} /> : null} key={row.spell} profession={profession} row={row} />;
          })}
        </View>
      ) : null}
    </View>
  );
}
