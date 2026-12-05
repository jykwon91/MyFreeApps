import { MACROS_COPY } from "@mygamingassistant/api-client/wow/data/macros/macrosCopy";
import { MACRO_TIPS } from "@mygamingassistant/api-client/wow/data/macros/macroTemplates";
import { SheetHeader, SheetModal, SheetScrollView, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Text } from "react-native";
import { MACRO_MESSAGES } from "../../../constants/wowMacros";
import { phoneMacroSteps } from "../../../utils/phoneMacroSteps";
import SheetRow from "../shared/SheetRow";

/** "How to make a macro": a row that opens the steps and the tips that trip beginners up. */
export default function MacroHowToRow() {
  const { colors, spacing, fontSize } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const body = { fontSize: fontSize.md, color: colors.foreground };
  return (
    <>
      <SheetRow label={MACROS_COPY.howToHeading} onPress={() => setIsOpen(true)} />
      <SheetModal isOpen={isOpen} onRequestClose={() => setIsOpen(false)}>
        <SheetHeader actions={[{ label: MACRO_MESSAGES.close, onPress: () => setIsOpen(false) }]} title={MACROS_COPY.howToHeading} />
        <SheetScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}>
          {phoneMacroSteps().map((step, index) => (
            <Text key={step} style={body}>{`${index + 1}. ${step}`}</Text>
          ))}
          <Text accessibilityRole="header" style={[body, { fontWeight: "600" }]}>
            {MACROS_COPY.tipsHeading}
          </Text>
          {MACRO_TIPS.map((tip) => (
            <Text key={tip} style={body}>{`• ${tip}`}</Text>
          ))}
        </SheetScrollView>
      </SheetModal>
    </>
  );
}
