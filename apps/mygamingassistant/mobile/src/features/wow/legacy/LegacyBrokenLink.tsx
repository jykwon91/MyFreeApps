import { LEGACY_COPY } from "@mygamingassistant/api-client/wow/data/legacy/legacyCopy";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import { LEGACY_TEST_IDS } from "../../../constants/wowLegacy";

/** What to tell before the trees when the link's plan was no character's. Plain text: a note that is there when the screen opens is never announced. */
export default function LegacyBrokenLink() {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <Text
      style={{ padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.inputBorder, fontSize: fontSize.md, color: colors.foreground }}
      testID={LEGACY_TEST_IDS.brokenLink}
    >
      {LEGACY_COPY.brokenLink}
    </Text>
  );
}
