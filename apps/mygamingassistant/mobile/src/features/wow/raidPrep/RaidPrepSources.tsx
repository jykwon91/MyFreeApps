import { RAID_PREP_COPY } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepCopy";
import { RAID_PREP_SOURCES, RAID_RESET_NOTE } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepRaids";
import type { RaidPrepData } from "@mygamingassistant/api-client/wow/types/raidPrep/raidPrepData";
import { useOpenLink, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { RAID_PREP_TEST_IDS } from "../../../constants/wowRaidPrep";
import TextLink from "../shared/TextLink";

/** Where the screen's facts come from, how old they are, and what is in the game files but not open. */
export default function RaidPrepSources({ data }: { data: RaidPrepData }) {
  const { colors, spacing, fontSize } = useTheme();
  const openLink = useOpenLink();
  const small = { fontSize: fontSize.sm, color: colors.mutedForeground };
  return (
    <View style={{ gap: spacing.sm, borderTopWidth: 1, borderColor: colors.border, paddingTop: spacing.md }} testID={RAID_PREP_TEST_IDS.sources}>
      <Text style={small}>{RAID_RESET_NOTE}</Text>
      <Text style={small}>{RAID_PREP_COPY.checked(data.generatedAt, data.apiBuild, data.clientBuild)}</Text>
      <Text style={small}>{RAID_PREP_COPY.otherRaids(data.otherRaidMaps)}</Text>
      {RAID_PREP_SOURCES.map((source) => (
        <TextLink isSmall key={source.url} label={source.label} onPress={() => void openLink(source.url)} />
      ))}
    </View>
  );
}
