import { PRICE_REFRESH_COPY } from "@mygamingassistant/api-client/wow/data/priceRefreshConfig";
import { refreshCooldownCopy } from "@mygamingassistant/api-client/wow/data/refreshCooldownCopy";
import { usePriceRefresh } from "@mygamingassistant/api-client/wow/hooks/usePriceRefresh";
import { cooldownMinutes } from "@mygamingassistant/api-client/wow/lib/refreshCooldown";
import type { PriceHouse } from "@mygamingassistant/api-client/wow/types/priceHouse";
import { LoadingButton, LoadingRegion, Skeleton, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PRICE_MESSAGES, PRICE_TEST_IDS } from "../../../constants/wowPrices";

/**
 * "Refresh now": asks the server to pull this auction house from Blizzard. Waits out the server's cooldown (and says
 * how long), and says plainly when Blizzard has nothing newer yet. Key it by house, so another house starts clean.
 * It's left out when the refresh state can't be read, as it is offline.
 */
export default function PriceRefreshButton({ house }: { house: PriceHouse }) {
  const { colors, spacing, fontSize } = useTheme();
  const { isReady, loadFailed, isRefreshing, cooldownLeft, notice, refresh } = usePriceRefresh(house);
  if (loadFailed) return null;
  if (!isReady) {
    return (
      <LoadingRegion label={PRICE_MESSAGES.loadingRefresh} testID={PRICE_TEST_IDS.refreshSkeleton}>
        <Skeleton height={44} width={128} />
      </LoadingRegion>
    );
  }
  const coolingDown = cooldownLeft > 0 && !isRefreshing;
  const note = notice ?? (coolingDown ? refreshCooldownCopy(cooldownMinutes(cooldownLeft)) : null);
  return (
    <View style={{ alignItems: "flex-start", gap: spacing.xs }} testID={PRICE_TEST_IDS.refresh}>
      <LoadingButton disabled={coolingDown} isLoading={isRefreshing} loadingText={PRICE_REFRESH_COPY.loading} onPress={refresh} variant="secondary">
        {PRICE_REFRESH_COPY.button}
      </LoadingButton>
      {note ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{note}</Text> : null}
    </View>
  );
}
