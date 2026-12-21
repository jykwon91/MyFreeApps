import { BUILDS_COPY } from "@mygamingassistant/api-client/wow/data/builds/buildsCopy";
import { WARLOCK_DAMAGE_GUIDE } from "@mygamingassistant/api-client/wow/data/builds/warlockTalentBuilds";
import type { WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import { TALENTS_PATH } from "@mygamingassistant/api-client/wow/data/talents/talentConfig";
import type { PlaystyleId } from "@mygamingassistant/api-client/wow/types/builds/playstyleId";
import { useOpenLink, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { BUILDS_MESSAGES, BUILDS_TEST_IDS } from "../../../constants/wowBuilds";
import TextLink from "../shared/TextLink";
import WowLink from "../shared/WowLink";

/** No build of ours for this choice: say so, and point to the calculator (and a published guide when there is one). */
export default function NoTalentBuild({ classId, playstyle }: { classId: WowClassId; playstyle: PlaystyleId }) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const openLink = useOpenLink();
  const guide = classId === "warlock" && playstyle === "spec" ? WARLOCK_DAMAGE_GUIDE : null;
  const body = { fontSize: fontSize.md, color: colors.foreground };
  return (
    <View style={{ gap: spacing.xs, padding: spacing.md, borderWidth: 1, borderStyle: "dashed", borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={BUILDS_TEST_IDS.noTalentBuild}>
      <Text style={body}>{BUILDS_COPY.noTalentBuild}</Text>
      {classId !== "warlock" ? <Text style={body}>{BUILDS_MESSAGES.warlocksOnly}</Text> : null}
      {guide ? (
        <Text style={body}>
          {BUILDS_COPY.guideLead}{" "}
          <Text accessibilityRole="link" onPress={() => void openLink(guide.url)} style={{ color: colors.primary }}>
            {guide.title}
          </Text>{" "}
          {BUILDS_COPY.guideChecked(guide.checked)}
        </Text>
      ) : null}
      <WowLink href={`${TALENTS_PATH}/${classId}`}>{(open) => <TextLink label={BUILDS_COPY.openCalculator} onPress={open} />}</WowLink>
    </View>
  );
}
