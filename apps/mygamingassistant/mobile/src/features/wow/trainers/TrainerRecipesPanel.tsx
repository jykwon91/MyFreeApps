import { MAX_CRAFT_SKILL } from "@mygamingassistant/api-client/wow/crafting/craftRoute";
import { NO_SOURCE_TRAINERS_TAG } from "@mygamingassistant/api-client/wow/data/provenance/noSourceTags";
import { TRAINER_PANEL_COPY } from "@mygamingassistant/api-client/wow/data/trainers/trainersConfig";
import { useCraftingSkill } from "@mygamingassistant/api-client/wow/hooks/useCraftingSkill";
import { useRecipeLookup } from "@mygamingassistant/api-client/wow/hooks/useRecipeLookup";
import { useTrainerNpcSpells } from "@mygamingassistant/api-client/wow/hooks/useTrainerNpcSpells";
import { panelSummary } from "@mygamingassistant/api-client/wow/lib/trainers/markedSummary";
import { markTrainerRecipes } from "@mygamingassistant/api-client/wow/lib/trainers/markTrainerRecipes";
import { trainerNpcRecipes } from "@mygamingassistant/api-client/wow/lib/trainers/trainerRecipes";
import type { CraftingProfession } from "@mygamingassistant/api-client/wow/types/crafting";
import type { RecipeMarks } from "@mygamingassistant/api-client/wow/types/trainers/recipeMarks";
import { SectionError, useTheme } from "@platform/mobile";
import { useContext, useEffect, useRef, type ComponentRef, type ReactNode } from "react";
import { Text, View } from "react-native";
import { TRAINER_TEST_IDS, TRAINERS_MESSAGES } from "../../../constants/wowTrainers";
import NumberField from "../../../components/NumberField";
import ProvenanceBadge from "../shared/ProvenanceBadge";
import { ScrollBackContext } from "../shared/ScrollBackContext";
import TrainerRecipeRow from "./TrainerRecipeRow";
import TrainerRecipesPanelHeader from "./TrainerRecipesPanelHeader";
import TrainerRecipesSkeleton from "./TrainerRecipesSkeleton";

interface TrainerRecipesPanelProps {
  npcId: number;
  trainerName: string;
  profession: CraftingProfession;
  onClose: () => void;
  /** Your character: its skill replaces the typed one, and recipes it has read "Known". */
  marks: RecipeMarks | null;
}

/** Everything one trainer teaches, with what you can learn now. It brings itself into view when it opens. */
export default function TrainerRecipesPanel({ npcId, trainerName, profession, onClose, marks }: TrainerRecipesPanelProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const spells = useTrainerNpcSpells();
  const lookup = useRecipeLookup();
  const [playerSkill, updateSkill] = useCraftingSkill(profession);
  const ref = useRef<ComponentRef<typeof View>>(null);
  const scrollBack = useContext(ScrollBackContext);
  useEffect(() => {
    if (ref.current) scrollBack(ref.current);
  }, [scrollBack]);

  const frame = (children: ReactNode) => (
    <View ref={ref} style={{ gap: spacing.md, padding: spacing.lg, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={TRAINER_TEST_IDS.panel}>
      <TrainerRecipesPanelHeader name={trainerName} onClose={onClose} />
      {children}
    </View>
  );

  if (spells.status === "error") {
    return frame(<SectionError isRetrying={false} message={TRAINER_PANEL_COPY.error} onRetry={spells.retry} retryLabel={TRAINERS_MESSAGES.retry} retryingLabel={TRAINERS_MESSAGES.retrying} />);
  }
  if (spells.status === "loading" || lookup === null) return frame(<TrainerRecipesSkeleton />);

  // The character's skill wins over a typed one, except for the other faction's character (only "Known" applies).
  const characterSkill = marks && !marks.knownOnly ? marks.mine.skill : null;
  const skill = characterSkill ?? playerSkill;
  const rows = markTrainerRecipes(trainerNpcRecipes(npcId, profession, spells.data, lookup, skill), marks);
  const summary = panelSummary(rows, skill);
  const note = { fontSize: fontSize.md, color: colors.mutedForeground } as const;
  return frame(
    <>
      {characterSkill === null ? <NumberField label={TRAINER_PANEL_COPY.yourSkill} max={MAX_CRAFT_SKILL} min={1} onChange={updateSkill} value={playerSkill} /> : null}
      {summary ? <Text style={note}>{summary}</Text> : null}
      {rows.length === 0 ? (
        <Text style={note}>{TRAINER_PANEL_COPY.noRecipes}</Text>
      ) : (
        <View>
          {rows.map((row) => (
            <TrainerRecipeRow key={row.spell} profession={profession} row={row} />
          ))}
        </View>
      )}
      <ProvenanceBadge {...NO_SOURCE_TRAINERS_TAG} />
    </>,
  );
}
