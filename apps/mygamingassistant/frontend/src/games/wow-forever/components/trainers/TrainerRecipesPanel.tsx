import LoadErrorRetry from "@/components/game/LoadErrorRetry";
import NumberField from "@/games/wow-forever/components/shared/NumberField";
import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import TrainerRecipeRow from "@/games/wow-forever/components/trainers/TrainerRecipeRow";
import TrainerRecipesPanelHeader from "@/games/wow-forever/components/trainers/TrainerRecipesPanelHeader";
import TrainerRecipesSkeleton from "@/games/wow-forever/components/trainers/TrainerRecipesSkeleton";
import { MAX_CRAFT_SKILL } from "@mygamingassistant/api-client/wow/crafting/craftRoute";
import { TRAINER_PANEL_COPY } from "@mygamingassistant/api-client/wow/data/trainers/trainersConfig";
import { NO_SOURCE_TRAINERS_TAG } from "@mygamingassistant/api-client/wow/data/provenance/noSourceTags";
import { useCraftingSkill } from "@mygamingassistant/api-client/wow/hooks/useCraftingSkill";
import { useRecipeLookup } from "@mygamingassistant/api-client/wow/hooks/useRecipeLookup";
import { useTrainerNpcSpells } from "@mygamingassistant/api-client/wow/hooks/useTrainerNpcSpells";
import { panelSummary } from "@mygamingassistant/api-client/wow/lib/trainers/markedSummary";
import { markTrainerRecipes } from "@mygamingassistant/api-client/wow/lib/trainers/markTrainerRecipes";
import { trainerNpcRecipes } from "@mygamingassistant/api-client/wow/lib/trainers/trainerRecipes";
import type { CraftingProfession } from "@mygamingassistant/api-client/wow/types/crafting";
import type { RecipeMarks } from "@mygamingassistant/api-client/wow/types/trainers/recipeMarks";

interface TrainerRecipesPanelProps {
  npcId: number;
  trainerName: string;
  profession: CraftingProfession;
  onClose: () => void;
  /** Your character: its skill replaces the typed one, and recipes it has read "Known". */
  marks: RecipeMarks | null;
}

/**
 * All recipes a trainer NPC teaches, with can-learn highlighting.
 * Loaded lazily; `onClose` navigates back to the trainer list.
 */
export default function TrainerRecipesPanel({ npcId, trainerName, profession, onClose, marks }: TrainerRecipesPanelProps) {
  const spells = useTrainerNpcSpells();
  const lookup = useRecipeLookup();
  const [playerSkill, updateSkill] = useCraftingSkill(profession);

  const isLoading = spells.status === "loading" || (spells.status === "ready" && lookup === null);

  if (spells.status === "error") {
    return (
      <div className="rounded-xl border bg-card p-4 space-y-3" data-testid="trainer-recipes-panel">
        <TrainerRecipesPanelHeader name={trainerName} onClose={onClose} />
        <LoadErrorRetry message={TRAINER_PANEL_COPY.error} onRetry={spells.retry} retrying={false} />
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="rounded-xl border bg-card p-4 space-y-3" data-testid="trainer-recipes-panel">
        <TrainerRecipesPanelHeader name={trainerName} onClose={onClose} />
        <TrainerRecipesSkeleton />
      </div>
    );
  }

  // The character's skill wins over a typed one, except for the other faction's character (only "Known" applies).
  const characterSkill = marks && !marks.knownOnly ? marks.mine.skill : null;
  const skill = characterSkill ?? playerSkill;
  const rows = markTrainerRecipes(trainerNpcRecipes(npcId, profession, spells.data, lookup, skill), marks);
  const summary = panelSummary(rows, skill);

  return (
    <div className="rounded-xl border bg-card p-4 space-y-3" data-testid="trainer-recipes-panel">
      <TrainerRecipesPanelHeader name={trainerName} onClose={onClose} />
      <div className="flex flex-wrap items-end gap-3">
        {characterSkill === null && <NumberField
          label={TRAINER_PANEL_COPY.yourSkill}
          value={playerSkill}
          min={1}
          max={MAX_CRAFT_SKILL}
          onChange={updateSkill}
          className="flex flex-col gap-1 w-28"
        />}
        {summary && <p className="text-sm text-muted-foreground pb-1">{summary}</p>}
      </div>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">{TRAINER_PANEL_COPY.noRecipes}</p>
      ) : (
        <ul className="divide-y">
          {rows.map((row) => (
            <TrainerRecipeRow key={row.spell} row={row} profession={profession} />
          ))}
        </ul>
      )}
      <p className="text-xs text-muted-foreground">
        <ProvenanceBadge {...NO_SOURCE_TRAINERS_TAG} />
      </p>
    </div>
  );
}
