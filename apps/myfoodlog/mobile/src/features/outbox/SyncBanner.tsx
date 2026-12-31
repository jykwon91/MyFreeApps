import { OUTBOX_STATUS } from "@platform/core/constants/outbox";
import { Banner } from "@platform/mobile";
import { View } from "react-native";
import { TEST_IDS } from "../../constants/testIds";
import { syncBannerState } from "../../utils/syncBannerState";
import { waitingSummary } from "../../utils/waitingItems";
import { useOutbox } from "./useOutbox";

/** On Now: offline, visits stay on the phone (and how many wait); back online, a quiet "Syncing" until they've gone. */
export default function SyncBanner() {
  const { isOnline, rows, isWaitingToSync, isStoreUnavailable } = useOutbox();
  const queued = rows.filter((row) => row.status === OUTBOX_STATUS.QUEUED);
  const state = syncBannerState({ isOnline, summary: waitingSummary(queued), hasQueued: queued.length > 0, isWaitingToSync, isStoreUnavailable });
  if (state === null) return null;
  return (
    <View testID={TEST_IDS.syncBanner}>
      <Banner message={state.message} tone={state.tone} />
    </View>
  );
}
