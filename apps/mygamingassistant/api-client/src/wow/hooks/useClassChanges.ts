import { useCallback } from "react";
import { loadClassChanges } from "../lib/changes/loadClassChanges";
import type { WowClassId } from "../data/classes";
import type { ClassChanges } from "../types/changes/classChanges";
import type { RetryableLoad } from "../types/shared/retryableLoad";
import { useRetryableLoad } from "./useRetryableLoad";

/**
 * Loads talents and class-spell changes for `classId`.
 *
 * Reuses the same lazy shards as the Changes page — a second caller in the same
 * visit gets the cached promise.
 */
export function useClassChanges(classId: WowClassId): RetryableLoad<ClassChanges> {
  const load = useCallback(() => loadClassChanges(classId), [classId]);
  return useRetryableLoad(load);
}
