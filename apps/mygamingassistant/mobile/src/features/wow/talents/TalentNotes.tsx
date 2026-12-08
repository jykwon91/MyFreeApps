import { TALENTS_COPY } from "@mygamingassistant/api-client/wow/data/talents/talentsCopy";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import { TALENTS_TEST_IDS } from "../../../constants/wowTalents";

/** What to tell before the trees, when it applies. Plain text: a note that is there when the screen opens is never announced. */
export default function TalentNotes({ isLinkBroken }: { isLinkBroken: boolean }) {
  const { colors, spacing, radius, fontSize } = useTheme();
  if (!isLinkBroken) return null;
  return (
    <Text
      style={{ padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.inputBorder, fontSize: fontSize.md, color: colors.foreground }}
      testID={TALENTS_TEST_IDS.brokenLink}
    >
      {TALENTS_COPY.brokenLink}
    </Text>
  );
}
