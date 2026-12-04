import { getWowPlatform } from "@/games/wow-forever/lib/platform/wowPlatform";

export function showSuccess(message: string): void {
  getWowPlatform().toast.success(message);
}

export function showError(message: string): void {
  getWowPlatform().toast.error(message);
}
