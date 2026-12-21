import { GEAR_COPY } from "@mygamingassistant/api-client/wow/data/gear/gearCopy";
import { PUBLISHED_LIST } from "@mygamingassistant/api-client/wow/data/gear/gearPageConfig";
import { PRE_BIS_PATH } from "@mygamingassistant/api-client/wow/data/preBis/preBisConfig";
import { useOpenLink, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GEAR_TEST_IDS } from "../../../constants/wowGear";
import TextLink from "../shared/TextLink";
import WowLink from "../shared/WowLink";

/** What phase the lists are for, what the scores rest on, and why the order is only approximate. Plain text: a note there when the screen opens is never announced. */
export default function GearPhaseNote() {
  const { colors, spacing, radius, fontSize } = useTheme();
  const openLink = useOpenLink();
  const body = { fontSize: fontSize.md, color: colors.foreground };
  return (
    <View style={{ gap: spacing.xs, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.inputBorder }} testID={GEAR_TEST_IDS.phase}>
      <Text style={body}>
        <Text style={{ fontWeight: "600" }}>{GEAR_COPY.phaseTitle}</Text> {GEAR_COPY.phaseBody}
      </Text>
      <WowLink fallback={<Text style={body}>{GEAR_COPY.preBisLink}</Text>} href={PRE_BIS_PATH}>
        {(open) => <TextLink label={GEAR_COPY.preBisLink} onPress={open} />}
      </WowLink>
      <Text style={body}>{GEAR_COPY.comparePrefix}</Text>
      <TextLink
        accessibilityLabel={`${GEAR_COPY.publishedLink(PUBLISHED_LIST.name)} ${GEAR_COPY.publishedChecked(PUBLISHED_LIST.checked)}`}
        label={GEAR_COPY.publishedLink(PUBLISHED_LIST.name)}
        onPress={() => void openLink(PUBLISHED_LIST.url)}
      />
      <Text accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{GEAR_COPY.publishedChecked(PUBLISHED_LIST.checked)}</Text>
    </View>
  );
}
