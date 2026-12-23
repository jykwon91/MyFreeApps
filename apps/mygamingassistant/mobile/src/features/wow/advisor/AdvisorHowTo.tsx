import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { ADVISOR_HOW_TO_STEPS, ADVISOR_MESSAGES, ADVISOR_TEST_IDS } from "../../../constants/wowAdvisor";
import Disclosure from "../shared/Disclosure";

/** The steps for getting the two files from the PC the game runs on to this phone. Open while no files are kept. */
export default function AdvisorHowTo({ defaultOpen }: { defaultOpen: boolean }) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <Disclosure defaultOpen={defaultOpen} label={ADVISOR_MESSAGES.howToTitle}>
      <View style={{ gap: spacing.sm }} testID={ADVISOR_TEST_IDS.howTo}>
        {ADVISOR_HOW_TO_STEPS.map((step, index) => (
          <View key={step} style={{ flexDirection: "row", gap: spacing.sm }}>
            <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{`${index + 1}.`}</Text>
            <Text style={{ flex: 1, fontSize: fontSize.md, color: colors.foreground }}>{step}</Text>
          </View>
        ))}
      </View>
    </Disclosure>
  );
}
