/** Text kept only for this visit (on the website: this tab), forgotten when it ends. */
import { getWowPlatform } from "./wowPlatform";

export function readVisitText(key: string): string | null {
  return getWowPlatform().visitStorage.read(key);
}

export function writeVisitText(key: string, text: string): void {
  getWowPlatform().visitStorage.write(key, text);
}

export function removeVisitText(key: string): void {
  getWowPlatform().visitStorage.remove(key);
}
