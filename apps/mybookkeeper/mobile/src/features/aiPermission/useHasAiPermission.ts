import { useAiPermissionState } from "./useAiPermissionState";

export function useHasAiPermission(): boolean {
  return useAiPermissionState() === "allowed";
}
