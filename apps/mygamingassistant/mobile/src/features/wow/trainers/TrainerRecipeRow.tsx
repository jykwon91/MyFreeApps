import { useRecipeLookup } from "@mygamingassistant/api-client/wow/hooks/useRecipeLookup";
import { findRecipeEntry } from "@mygamingassistant/api-client/wow/lib/recipes/recipeEntryLookup";
import { formatPrice } from "@mygamingassistant/api-client/wow/crafting/matPrices";
import { TRAINER_PANEL_COPY } from "@mygamingassistant/api-client/wow/data/trainers/trainersConfig";
import type { CraftingProfession } from "@mygamingassistant/api-client/wow/types/crafting";
import type { TrainerRecipeRow as TrainerRecipeRowData } from "@mygamingassistant/api-client/wow/types/trainers/trainerRecipeRow";
import { useTheme } from "@platform/mobile";
import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { TRAINER_TEST_IDS } from "../../../constants/wowTrainers";
import SpellTag from "../spellbook/SpellTag";
import RecipeNameLink from "../professions/RecipeNameLink";
import TrainerRecipeStatus from "./TrainerRecipeStatus";

interface TrainerRecipeRowProps {
  row: TrainerRecipeRowData;
  profession: CraftingProfession;
  /** Under the row: who teaches it, when only a trainer or two do. */
  footer?: ReactNode;
}

/** One recipe a trainer teaches: icon, name, your status with it, the skill to learn it and what training costs. */
export default function TrainerRecipeRow({ row, profession, footer }: TrainerRecipeRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { spell, name, skill, cost, spec, status } = row;
  const lookup = useRecipeLookup();
  const shown = name ?? String(spell);
  const entry = lookup ? findRecipeEntry(lookup, profession, spell, shown) : null;
  const small = { fontSize: fontSize.sm, color: colors.mutedForeground } as const;
  return (
    <View style={{ gap: spacing.xs, paddingVertical: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border }} testID={TRAINER_TEST_IDS.recipe}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: spacing.md }}>
        <View style={{ flex: 1, gap: spacing.xs }}>
          <RecipeNameLink icon={entry?.icon ?? null} name={shown} profession={profession} />
          {spec ? <SpellTag label={TRAINER_PANEL_COPY.specOnly(spec)} /> : null}
        </View>
        <View style={{ alignItems: "flex-end", gap: spacing.xs }}>
          <TrainerRecipeStatus skill={skill} status={status} />
          {status !== "needs-skill" ? <Text style={small}>{TRAINER_PANEL_COPY.skill(skill)}</Text> : null}
          {cost > 0 ? <Text style={small}>{formatPrice(cost)}</Text> : null}
        </View>
      </View>
      {footer}
    </View>
  );
}
