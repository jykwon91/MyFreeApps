import { MACROS_COPY } from "@mygamingassistant/api-client/wow/data/macros/macrosCopy";
import { MACRO_TIPS } from "@mygamingassistant/api-client/wow/data/macros/macroTemplates";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import { phoneMacroSteps } from "../../../utils/phoneMacroSteps";
import BulletLine from "../shared/BulletLine";
import InfoSheetRow from "../shared/InfoSheetRow";

/** "How to make a macro": a row that opens the steps and the tips that trip beginners up. */
export default function MacroHowToRow() {
  const { colors, fontSize } = useTheme();
  const body = { fontSize: fontSize.md, color: colors.foreground };
  return (
    <InfoSheetRow title={MACROS_COPY.howToHeading}>
      {phoneMacroSteps().map((step, index) => (
        <Text key={step} style={body}>{`${index + 1}. ${step}`}</Text>
      ))}
      <Text accessibilityRole="header" style={[body, { fontWeight: "600" }]}>
        {MACROS_COPY.tipsHeading}
      </Text>
      {MACRO_TIPS.map((tip) => (
        <BulletLine key={tip} text={tip} />
      ))}
    </InfoSheetRow>
  );
}
