import { couldntLoadPricesText } from "@mygamingassistant/api-client/wow/data/prices/priceCopy";
import { LOAD_STATUS } from "@mygamingassistant/api-client/wow/data/loadStatus";
import { useAuctionPrices } from "@mygamingassistant/api-client/wow/hooks/useAuctionPrices";
import type { PriceFaction } from "@mygamingassistant/api-client/wow/types/priceFaction";
import { Banner, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PRICE_MESSAGES, PRICE_TEST_IDS } from "../../../constants/wowPrices";
import PriceCredit from "./PriceCredit";
import PriceStatusSkeleton from "./PriceStatusSkeleton";

interface PriceStatusLineProps {
  /** What the section shows when the prices don't load, e.g. "showing the recipes without prices". */
  withoutPrices: string;
  /** Whose auction house; left out = the player's own faction. */
  faction?: PriceFaction;
  /** The section already offers its own way to try again when nothing loads, so the line doesn't offer a second. */
  retryInList?: boolean;
}

/**
 * The single line above any priced section: whose auction house the prices are from and when Blizzard took them.
 * While loading it is a skeleton of that line; when nothing loads, a way to try again. Saved prices fill in until
 * the live ones land, and stay (with a note) when a later read fails. The section renders either way.
 */
export default function PriceStatusLine({ withoutPrices, faction, retryInList = false }: PriceStatusLineProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { status, prices, origin, refreshFailed, retry } = useAuctionPrices(faction);
  const retryAction = { label: PRICE_MESSAGES.retry, onPress: retry };
  if (status === LOAD_STATUS.loading) return <PriceStatusSkeleton />;
  if (status === LOAD_STATUS.error || !prices) {
    return (
      <View testID={PRICE_TEST_IDS.failed}>
        <Banner actions={retryInList ? [] : [retryAction]} message={couldntLoadPricesText(withoutPrices)} tone="warning" />
      </View>
    );
  }
  const failedMessage = origin === "saved" ? PRICE_MESSAGES.failedSaved : PRICE_MESSAGES.failedLive;
  return (
    <View style={{ gap: spacing.xs }}>
      <PriceCredit hasPrices={prices.byId.size > 0} house={prices} key={prices.sourceUpdatedAt ?? "none"} sourceUpdatedAt={prices.sourceUpdatedAt} />
      {origin === "saved" && !refreshFailed ? (
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }} testID={PRICE_TEST_IDS.savedNote}>
          {PRICE_MESSAGES.savedChecking}
        </Text>
      ) : null}
      {refreshFailed ? (
        <View testID={PRICE_TEST_IDS.failed}>
          <Banner actions={[retryAction]} message={failedMessage} tone="warning" />
        </View>
      ) : null}
    </View>
  );
}
