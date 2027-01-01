import type { RaidFact } from "@mygamingassistant/api-client/wow/types/raidPrep/raidPrepRaid";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { RAID_PREP_TEST_IDS } from "../../../constants/wowRaidPrep";
import ProvenanceBadge from "../shared/ProvenanceBadge";

/** A fact about the raid and where it comes from. */
export default function RaidFactLine({ fact }: { fact: RaidFact }) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.xs }} testID={RAID_PREP_TEST_IDS.fact}>
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{fact.text}</Text>
      <ProvenanceBadge {...fact.proof} />
    </View>
  );
}
