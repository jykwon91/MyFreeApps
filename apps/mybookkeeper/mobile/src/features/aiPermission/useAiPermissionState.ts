import { useSyncExternalStore } from "react";
import type { AiPermissionState } from "../../types/AiPermissionState";
import { aiPermissionState, subscribeToAiPermission } from "./aiPermission";

export function useAiPermissionState(): AiPermissionState {
  return useSyncExternalStore(subscribeToAiPermission, aiPermissionState);
}
