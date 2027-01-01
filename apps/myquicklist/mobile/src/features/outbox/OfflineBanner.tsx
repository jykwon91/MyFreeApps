import { Banner, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { TEST_IDS } from "../../constants/testIds";
import { offlineBannerState } from "../../utils/offlineBannerState";
import { useOutbox } from "./useOutbox";

/** On Capture and Lists: offline, notes stay on the phone (and how many wait); back online, a quiet "Syncing" (or "Waiting to sync") until they've gone. */
export default function OfflineBanner() {
  const { spacing } = useTheme();
  const { isOnline, queuedCount, isWaitingToSync } = useOutbox();
  const state = offlineBannerState(isOnline, queuedCount, isWaitingToSync);
  if (state === null) return null;
  return (
    <View style={{ paddingHorizontal: spacing.md, paddingTop: spacing.sm }} testID={TEST_IDS.offlineBanner}>
      <Banner message={state.message} tone={state.tone} />
    </View>
  );
}
