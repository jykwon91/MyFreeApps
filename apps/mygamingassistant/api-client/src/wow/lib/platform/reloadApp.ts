import { getWowPlatform } from "./wowPlatform";

/** "Try again" by starting the app over. The phone can't do this: pages it shows retry in place with `useRetryableLoad`. */
export function reloadApp(): void {
  getWowPlatform().reloadApp();
}
