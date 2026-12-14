import { clientBuildLabel } from "../../lib/whatsNew/clientBuildLabel";
import { verifiedFieldLabel } from "../../lib/whatsNew/verifiedFieldLabel";
import type { ItemCheck } from "../../types/whatsNew/itemCheck";

/** The lines under the "Game data" footnote: how far behind the data is, and what was checked and when. */
export const DATA_FRESHNESS_COPY = {
  behind: (pinned: string, newest: string, newestOn: string) =>
    `A newer Forever build is out: ${clientBuildLabel(newest)}, ${newestOn}. This data is from ${clientBuildLabel(pinned)}.`,
  itemCheck: (check: ItemCheck, on: string) =>
    `Item ${check.fields.map(verifiedFieldLabel).join(", ")} were checked against Blizzard's Game Data API (build ${check.apiBuild}) on ${on}: ${check.checked.toLocaleString("en-US")} items, ${check.notInApi.toLocaleString("en-US")} not in the API and ${check.differ.toLocaleString("en-US")} that differ from it.`,
} as const;
