import { PRICE_REFRESH_COPY } from "@mygamingassistant/api-client/wow/data/priceRefreshConfig";
import { refreshCooldownCopy } from "@mygamingassistant/api-client/wow/data/refreshCooldownCopy";
import { usePriceRefresh } from "@mygamingassistant/api-client/wow/hooks/usePriceRefresh";
import { cooldownMinutes } from "@mygamingassistant/api-client/wow/lib/refreshCooldown";
import type { PriceHouse } from "@mygamingassistant/api-client/wow/types/priceHouse";
import { LoadingButton, LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useAnnouncement, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Text, View } from "react-native";
import { PRICE_MESSAGES, PRICE_NOTE_ANNOUNCE_DELAY_MS, PRICE_TEST_IDS } from "../../../constants/wowPrices";

/**
 * "Refresh now": asks the server to pull this auction house from Blizzard. Waits out the server's cooldown (and says
 * how long), and says plainly when Blizzard has nothing newer yet. What it says after a press is read out once (a cooldown
 * already running when the screen opens is not, and neither is its minute-by-minute change). Key it by house, so another house starts clean.
 * It's left out when the refresh state can't be read, as it is offline.
 */
export default function PriceRefreshButton({ house }: { house: PriceHouse }) {
  const { colors, spacing, fontSize } = useTheme();
  const { isReady, loadFailed, isRefreshing, cooldownLeft, notice, refresh } = usePriceRefresh(house);
  const [pressed, setPressed] = useState(false);
  const press = () => {
    setPressed(true);
    return refresh();
  };
  const [spoken, setSpoken] = useState<string | null>(null);
  const coolingDown = cooldownLeft > 0 && !isRefreshing;
  const note = notice ?? (coolingDown ? refreshCooldownCopy(cooldownMinutes(cooldownLeft)) : null);
  // The note as first worded, kept while it stays up so its minutes ticking down are not said again.
  const toSay = pressed ? note : null;
  if (toSay === null && spoken !== null) setSpoken(null);
  if (toSay !== null && spoken === null) setSpoken(toSay);
  useAnnouncement(spoken ?? undefined, "polite", { onChangeOnly: true, delayMs: PRICE_NOTE_ANNOUNCE_DELAY_MS });
  if (loadFailed) return null;
  if (!isReady) {
    return (
      <LoadingRegion label={PRICE_MESSAGES.loadingRefresh} testID={PRICE_TEST_IDS.refreshSkeleton}>
        <Skeleton height={MIN_TOUCH_TARGET} width={128} />
      </LoadingRegion>
    );
  }
  return (
    <View style={{ alignItems: "flex-start", gap: spacing.xs }} testID={PRICE_TEST_IDS.refresh}>
      <LoadingButton disabled={coolingDown} isLoading={isRefreshing} loadingText={PRICE_REFRESH_COPY.loading} onPress={press} variant="secondary">
        {PRICE_REFRESH_COPY.button}
      </LoadingButton>
      {note ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{note}</Text> : null}
    </View>
  );
}
