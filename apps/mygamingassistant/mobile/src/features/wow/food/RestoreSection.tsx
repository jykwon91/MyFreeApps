import { LOAD_STATUS } from "@mygamingassistant/api-client/wow/data/loadStatus";
import { useAuctionPrices } from "@mygamingassistant/api-client/wow/hooks/useAuctionPrices";
import { auctionCopper } from "@mygamingassistant/api-client/wow/prices/auctionPrices";
import type { SourceLookup } from "@mygamingassistant/api-client/wow/data/sourceDecode";
import type { RestoreChoices } from "@mygamingassistant/api-client/wow/types/restoreChoices";
import type { RestoreTrack } from "@mygamingassistant/api-client/wow/types/restoreTrack";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { FOOD_MESSAGES, FOOD_TEST_IDS } from "../../../constants/wowFood";
import RestoreMageRow from "./RestoreMageRow";
import RestoreOptionRow from "./RestoreOptionRow";
import { restoreOptionKey } from "@mygamingassistant/api-client/wow/food/restoreOptionKey";

interface RestoreSectionProps {
  track: RestoreTrack;
  choices: RestoreChoices;
  faction: PlayerFaction;
  sources: SourceLookup;
}

/** One column of the page: a Mage's free one first, then more ways to get it, cheapest first. */
export default function RestoreSection({ track, choices, faction, sources }: RestoreSectionProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { status, prices } = useAuctionPrices();
  const isEmpty = choices.mage === null && choices.others.length === 0;
  return (
    <View style={{ gap: spacing.sm }} testID={`${FOOD_TEST_IDS.restore}-${track}`}>
      <View>
        <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
          {FOOD_MESSAGES.restoreTitle[track]}
        </Text>
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{FOOD_MESSAGES.restoreSubtitle[track]}</Text>
      </View>
      {isEmpty ? <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{FOOD_MESSAGES.nothingAtLevel}</Text> : null}
      {choices.mage ? <RestoreMageRow option={choices.mage} track={track} /> : null}
      {choices.others.map((option) => (
        <RestoreOptionRow
          auctionCopper={prices ? auctionCopper(prices, option.id) : null}
          faction={faction}
          isLoading={status === LOAD_STATUS.loading}
          key={restoreOptionKey(option)}
          option={option}
          sources={sources.reagent(option.id)}
          track={track}
        />
      ))}
    </View>
  );
}
