import { PRE_BIS_COPY } from "@mygamingassistant/api-client/wow/data/preBis/preBisCopy";
import type { PreBisProgress } from "@mygamingassistant/api-client/wow/types/preBis/preBisProgress";
import { useAnnouncement } from "@platform/mobile";
import { PRE_BIS_ANNOUNCE_DELAY_MS } from "../constants/wowPreBis";

/**
 * Reads out how many slots are done and the next run once a tick or a setting has changed them and the taps stop; nothing when the screen opens.
 * `interactions` counts those changes: the same words are read again for another one.
 */
export function usePreBisAnnouncement(progress: PreBisProgress, interactions: number): void {
  const [next] = progress.runs;
  const message = interactions > 0 ? `${PRE_BIS_COPY.slotsDone(progress.done, progress.withPick, progress.unknown)}. ${next ? PRE_BIS_COPY.nextRun(next.instance.name, next.slots) : PRE_BIS_COPY.noRunLeft}` : undefined;
  useAnnouncement(message, "polite", { delayMs: PRE_BIS_ANNOUNCE_DELAY_MS, repeatKey: interactions });
}
