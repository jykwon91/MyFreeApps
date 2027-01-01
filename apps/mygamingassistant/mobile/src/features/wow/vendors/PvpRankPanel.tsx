import { PVP_RANK_REWARDS, PVP_REWARDS_SOURCE, PVP_REWARDS_TEXT } from "@mygamingassistant/api-client/wow/data/vendors/pvpRankRewards";
import { spotText } from "@mygamingassistant/api-client/wow/lib/vendors/spotText";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import type { PvpHall } from "@mygamingassistant/api-client/wow/types/vendors/pvpHall";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { MIN_TOUCH_TARGET, useOpenLink, useTheme } from "@platform/mobile";
import { Pressable, Text, View } from "react-native";
import { VENDORS_TEST_IDS } from "../../../constants/wowVendors";
import DirectionsLink from "../shared/DirectionsLink";
import SectionCard from "../shared/SectionCard";
import ProvenanceBadge from "../shared/ProvenanceBadge";

/** What each PvP rank lets you buy (Blizzard), and where Classic's quartermasters stood for your side. */
export default function PvpRankPanel({ halls, faction }: { halls: readonly PvpHall[]; faction: PlayerFaction }) {
  const { colors, spacing, fontSize } = useTheme();
  const openLink = useOpenLink();
  const small = { fontSize: fontSize.sm, color: colors.mutedForeground };
  return (
    <View testID={VENDORS_TEST_IDS.pvp}>
      <SectionCard tag={{ provenance: PROVENANCE.published }} title={PVP_REWARDS_TEXT.title}>
        <Text style={small}>{PVP_REWARDS_TEXT.intro}</Text>
        <View style={{ gap: spacing.xs }}>
          {PVP_RANK_REWARDS.map(({ rank, reward }) => (
            <View accessible key={rank} style={{ flexDirection: "row", gap: spacing.sm }}>
              <Text style={{ ...small, width: 72 }}>{PVP_REWARDS_TEXT.rankLabel(rank)}</Text>
              <Text style={{ flex: 1, fontSize: fontSize.md, color: colors.foreground }}>{reward}</Text>
            </View>
          ))}
        </View>
        <Text style={small}>{PVP_REWARDS_TEXT.unknown}</Text>
        <Pressable
          accessibilityRole="link"
          onPress={() => void openLink(PVP_REWARDS_SOURCE.url)}
          style={({ pressed }) => ({ minHeight: MIN_TOUCH_TARGET, justifyContent: "center", opacity: pressed ? 0.6 : 1 })}
        >
          <Text style={{ fontSize: fontSize.sm, color: colors.primary }}>{PVP_REWARDS_SOURCE.label}</Text>
        </Pressable>
        {halls
          .filter((hall) => hall.faction === faction)
          .map((hall) => (
            <View key={hall.name} style={{ gap: spacing.xs }} testID={VENDORS_TEST_IDS.hall}>
              <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>
                {PVP_REWARDS_TEXT.halls} <Text style={{ fontWeight: "600" }}>{hall.name}</Text>
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.sm }}>
                <Text style={small}>{spotText({ ...hall, subzone: "" })}</Text>
                <ProvenanceBadge provenance={PROVENANCE.classic} />
              </View>
              <DirectionsLink name={hall.name} spot={hall} />
            </View>
          ))}
      </SectionCard>
    </View>
  );
}
