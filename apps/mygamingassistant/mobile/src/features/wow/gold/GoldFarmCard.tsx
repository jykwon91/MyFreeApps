import type { GoldFarm } from "@mygamingassistant/api-client/wow/gold/goldFarms";
import { farmPlaceLine, farmRate } from "@mygamingassistant/api-client/wow/lib/gold/farmCardText";
import { farmLines } from "@mygamingassistant/api-client/wow/lib/gold/farmLines";
import type { AuctionPrices } from "@mygamingassistant/api-client/wow/types/auctionPrices";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GOLD_MESSAGES, GOLD_TEST_IDS } from "../../../constants/wowGold";
import DirectionsLink from "../shared/DirectionsLink";
import GoldFarmLine from "./GoldFarmLine";

interface GoldFarmCardProps {
  farm: GoldFarm;
  rank: number;
  skinning: boolean;
  /** Null while loading, or when the prices didn't load: no auction values then. */
  prices: AuctionPrices | null;
}

/** One farm spot: who to kill and where (with its map coordinates), what an hour of it is worth, and what each kill gives. */
export default function GoldFarmCard({ farm, rank, skinning, prices }: GoldFarmCardProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const rate = farmRate(farm, skinning, prices);
  return (
    <View
      style={{ gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}
      testID={GOLD_TEST_IDS.farmCard}
    >
      <View style={{ gap: spacing.xs }}>
        <Text accessibilityRole="header" style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
          {GOLD_MESSAGES.rankLabel(rank, farm.name)}
        </Text>
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{farmPlaceLine(farm)}</Text>
      </View>
      <View style={{ gap: spacing.xs }} testID={GOLD_TEST_IDS.farmRate}>
        <Text style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>{rate.headline}</Text>
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{rate.basis}</Text>
      </View>
      {farmLines(farm, skinning, prices).map((line) => (
        <GoldFarmLine key={line.id} line={line} />
      ))}
      <DirectionsLink label={GOLD_MESSAGES.farmDirections} name={farm.name} spot={farm} />
    </View>
  );
}
