import { clientBuildLabel } from "../../lib/whatsNew/clientBuildLabel";

/** The two lines under the "Game data" footnote: how far behind the data is, and what was checked and when. */
export const DATA_FRESHNESS_COPY = {
  behind: (pinned: string, newest: string, newestOn: string) =>
    `A newer Forever build is out: ${clientBuildLabel(newest)}, ${newestOn}. This data is from ${clientBuildLabel(pinned)}.`,
  itemCheck: (apiBuild: string, on: string) =>
    `Item names, stats, prices and standing were checked against Blizzard's Game Data API (${clientBuildLabel(apiBuild)}) on ${on}.`,
} as const;
