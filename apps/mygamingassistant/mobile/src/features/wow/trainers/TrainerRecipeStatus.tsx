import { MY_PROFESSION_COPY } from "@mygamingassistant/api-client/wow/data/trainers/trainersConfig";
import type { TrainerRecipeRow } from "@mygamingassistant/api-client/wow/types/trainers/trainerRecipeRow";
import { useTheme } from "@platform/mobile";
import Check from "lucide-react-native/icons/check";
import { Text, View } from "react-native";
import { TRAINER_NOTE_ICON_SIZE, TRAINER_TEST_IDS } from "../../../constants/wowTrainers";

/** "Known" / "Can learn" / "Needs skill 225" in words, so a row's status never rests on colour alone. Says nothing when there is no skill to weigh. */
export default function TrainerRecipeStatus({ status, skill }: Pick<TrainerRecipeRow, "status" | "skill">) {
  const { colors, spacing, fontSize } = useTheme();
  if (status === "needs-data") return null;
  const style = { fontSize: fontSize.sm, color: colors.foreground } as const;
  if (status === "known") {
    return (
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }} testID={TRAINER_TEST_IDS.recipeStatus}>
        <Check color={colors.foreground} size={TRAINER_NOTE_ICON_SIZE} />
        <Text style={{ ...style, fontWeight: "600" }}>{MY_PROFESSION_COPY.known}</Text>
      </View>
    );
  }
  if (status === "can-learn") {
    return (
      <Text style={{ ...style, fontWeight: "700", color: colors.primary }} testID={TRAINER_TEST_IDS.recipeStatus}>
        {MY_PROFESSION_COPY.canLearn}
      </Text>
    );
  }
  return (
    <Text style={{ ...style, color: colors.mutedForeground }} testID={TRAINER_TEST_IDS.recipeStatus}>
      {MY_PROFESSION_COPY.needs(skill)}
    </Text>
  );
}
