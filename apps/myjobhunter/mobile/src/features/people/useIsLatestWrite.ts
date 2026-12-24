import { isLatestWrite, subscribeWrites } from "@myjobhunter/api-client/utils/personWrites";
import { useSyncExternalStore } from "react";
import type { UndoHandle } from "../../types/UndoHandle";

/** Whether the change can still be put back: true until anything newer is saved for the person, on any screen. Null when there is no change. */
export function useIsLatestWrite(handle: UndoHandle | null): boolean {
  return useSyncExternalStore(subscribeWrites, () => handle !== null && isLatestWrite(handle.personId, handle.requestId));
}
