import { clearPersonDrafts } from "./personDrafts";
import { clearPersonWrites } from "./personWrites";

/** What the people code remembers about each person's requests, forgotten when the account changes. */
export function clearPersonRegistries(): void {
  clearPersonDrafts();
  clearPersonWrites();
}
