import { LINKEDIN_CONNECTION_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/linkedInConnectionMessages";
import { useTheme } from "@platform/mobile";
import { useState } from "react";
import { Text, View } from "react-native";
import FoldToggle from "../../components/FoldToggle";
import { PHONE_CONNECTIONS_MESSAGES as PHONE } from "../../constants/connections";
import type { ConnectionsStepsProps } from "../../types/ConnectionsStepsProps";

/** How to get LinkedIn's export, folded as on the website: open at first when nothing is imported yet. */
export default function ConnectionsSteps({ startsOpen }: ConnectionsStepsProps) {
  const { colors, spacing, fontSize } = useTheme();
  const [isOpen, setIsOpen] = useState(startsOpen);
  return (
    <View>
      <FoldToggle hint={PHONE.stepsToggleHint} isOpen={isOpen} isTitle label={MESSAGES.stepsHeading} onToggle={() => setIsOpen((open) => !open)} />
      {isOpen ? (
        <View style={{ gap: spacing.xs }}>
          {MESSAGES.steps.map((step, index) => (
            <Text key={step} style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{`${index + 1}. ${step}`}</Text>
          ))}
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{PHONE.stepsLarge}</Text>
          <Text style={{ fontSize: fontSize.xs, color: colors.mutedForeground }}>{MESSAGES.privacy}</Text>
        </View>
      ) : null}
    </View>
  );
}
