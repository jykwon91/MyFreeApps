import type { RankTrainer as RankTrainerNpc } from "@mygamingassistant/api-client/wow/data/professions/rankTrainerTypes";
import { forFaction } from "@mygamingassistant/api-client/wow/lib/forFaction";
import { rankFacts } from "@mygamingassistant/api-client/wow/lib/trainers/rankFacts";
import type { CraftingProfession } from "@mygamingassistant/api-client/wow/types/crafting";
import type { ProfessionRankStep } from "@mygamingassistant/api-client/wow/types/trainers/professionRankStep";
import type { RecipeMarks } from "@mygamingassistant/api-client/wow/types/trainers/recipeMarks";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { TRAINER_TEST_IDS, TRAINERS_MESSAGES } from "../../../constants/wowTrainers";
import MilestoneWhere from "../shared/MilestoneWhere";
import RankTrainer from "../shared/RankTrainer";
import RankRecipes from "./RankRecipes";

interface RankCardProps {
  step: ProfessionRankStep;
  faction: PlayerFaction;
  /** "Alliance": the faction as the page words it. */
  factionName: string;
  /** "Tailoring". */
  professionLabel: string;
  zoneId: number | null;
  /** A crafting profession: what this rank teaches. Absent for gathering, Cooking and Fishing. */
  recipes?: {
    profession: CraftingProfession;
    steps: readonly ProfessionRankStep[];
    trainers: readonly RankTrainerNpc[];
    marks: RecipeMarks | null;
  };
}

/** One rank: the skill and level it needs, the cap it gives, and who trains it when that isn't every trainer. */
export default function RankCard({ step, faction, factionName, professionLabel, zoneId, recipes }: RankCardProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={TRAINER_TEST_IDS.rank}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
        {step.name}
      </Text>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{rankFacts(step)}</Text>
      {step.milestone ? <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{forFaction(step.milestone.detail, faction)}</Text> : null}
      {step.milestone ? <MilestoneWhere faction={faction} step={step.milestone} zoneId={zoneId} /> : null}
      {step.craftingRank ? <RankTrainer faction={faction} professionLabel={professionLabel} rank={step.craftingRank} zoneId={zoneId} /> : null}
      {!step.milestone && !step.craftingRank ? <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{TRAINERS_MESSAGES.anyTrainer}</Text> : null}
      {recipes ? <RankRecipes factionLabel={factionName} marks={recipes.marks} profession={recipes.profession} rankName={step.name} steps={recipes.steps} trainers={recipes.trainers} /> : null}
    </View>
  );
}
