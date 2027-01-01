import { BUILDS_COPY } from "@mygamingassistant/api-client/wow/data/builds/buildsCopy";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import { BUILDS_TEST_IDS } from "../../../constants/wowBuilds";

/** What the rankings rest on, and why they're only approximate. Plain text: a note there when the screen opens is never announced. */
export default function BuildPhaseNote() {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <Text
      style={{ padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.inputBorder, fontSize: fontSize.md, color: colors.foreground }}
      testID={BUILDS_TEST_IDS.phase}
    >
      <Text style={{ fontWeight: "600" }}>{BUILDS_COPY.approximateTitle}</Text> {BUILDS_COPY.approximateBody}
    </Text>
  );
}
