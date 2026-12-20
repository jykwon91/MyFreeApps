import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { TRAINER_TEST_IDS, TRAINERS_MESSAGES } from "../../../constants/wowTrainers";
import TrainerSubjectList from "./TrainerSubjectList";

/** A link to a class or profession the game doesn't have: say so, with the ones it does. */
export default function UnknownTrainerSubject({ slug }: { slug: string }) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.lg }} testID={TRAINER_TEST_IDS.notFound}>
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{TRAINERS_MESSAGES.unknownSubject(slug)}</Text>
      <TrainerSubjectList replace />
    </View>
  );
}
