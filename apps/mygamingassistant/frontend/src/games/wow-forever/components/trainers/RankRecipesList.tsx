import { useId, useMemo, useState } from "react";
import { ChevronDown, ScrollText } from "lucide-react";
import LoadErrorRetry from "@/components/game/LoadErrorRetry";
import RecipeOnlyFromLine from "@/games/wow-forever/components/trainers/RecipeOnlyFromLine";
import TrainerRecipeRow from "@/games/wow-forever/components/trainers/TrainerRecipeRow";
import { RANK_RECIPES_COPY } from "@mygamingassistant/api-client/wow/data/trainers/trainersConfig";
import { useRecipeLookup } from "@mygamingassistant/api-client/wow/hooks/useRecipeLookup";
import { useTrainerNpcSpells } from "@mygamingassistant/api-client/wow/hooks/useTrainerNpcSpells";
import { recipeOnlyFrom } from "@mygamingassistant/api-client/wow/lib/trainers/recipeOnlyFrom";
import { rankMarkedSuffix } from "@mygamingassistant/api-client/wow/lib/trainers/markedSummary";
import { markTrainerRecipes } from "@mygamingassistant/api-client/wow/lib/trainers/markTrainerRecipes";
import { rankRecipes } from "@mygamingassistant/api-client/wow/lib/trainers/rankRecipes";
import type { RankTrainer } from "@mygamingassistant/api-client/wow/data/professions/rankTrainerTypes";
import type { CraftingProfession } from "@mygamingassistant/api-client/wow/types/crafting";
import type { ProfessionRankStep } from "@mygamingassistant/api-client/wow/types/trainers/professionRankStep";
import type { RecipeMarks } from "@mygamingassistant/api-client/wow/types/trainers/recipeMarks";

interface RankRecipesListProps {
  rankName: string;
  profession: CraftingProfession;
  /** Every rank of the profession, in order — where one rank's recipes end and the next's begin. */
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
export default function RankRecipesList({ rankName, profession, steps, trainers, factionLabel, marks }: RankRecipesListProps) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const npcSpells = useTrainerNpcSpells();
  const lookup = useRecipeLookup();
  const npcSpellsData = npcSpells.status === "ready" ? npcSpells.data : null;
  const rows = useMemo(
    () => (npcSpellsData && lookup
      ? markTrainerRecipes(rankRecipes(profession, steps, npcSpellsData[profession], lookup).get(rankName) ?? [], marks)
      : null),
    [npcSpellsData, lookup, profession, steps, rankName, marks],
  );
  if (npcSpells.status === "error") {
    return <LoadErrorRetry message={RANK_RECIPES_COPY.error} onRetry={npcSpells.retry} retrying={false} />;
  }
  if (rows && rows.length === 0) return null;
  const onlyFromLine = (spell: number) => {
    if (!npcSpellsData) return null;
    const teachers = recipeOnlyFrom(spell, npcSpellsData[profession], trainers, RANK_RECIPES_COPY.onlyFromMax);
    return teachers ? <RecipeOnlyFromLine teachers={teachers} factionLabel={factionLabel} /> : null;
  };
  return (
    <div className="space-y-1" data-testid="rank-recipes">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        disabled={!rows}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-primary underline-offset-2 hover:underline disabled:opacity-60 min-h-[44px] sm:min-h-[32px]"
      >
        <ScrollText className="h-4 w-4 shrink-0" aria-hidden />
        {rows ? RANK_RECIPES_COPY.toggle(rankName, rows.length) + rankMarkedSuffix(rows, marks !== null) : RANK_RECIPES_COPY.loading(rankName)}
        <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>
      {open && rows ? (
        <ul id={listId} aria-label={RANK_RECIPES_COPY.listLabel(rankName)} className="divide-y">
          {rows.map((row) => (
            <TrainerRecipeRow
              key={row.spell}
              row={row}
              profession={profession}
              footer={onlyFromLine(row.spell)}
            />
          ))}
        </ul>
      ) : null}
    </div>
  );
}
