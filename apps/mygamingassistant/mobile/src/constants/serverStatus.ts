import { RETRY_MESSAGES } from "./retry";
/** The phone's own words for the server status page; those the website says too are in the shared copy. */
export const SERVER_STATUS_MESSAGES = {
  title: "Server status",
  liveHeading: "Live status",
  region: "Region",
  loadingLive: "Loading server status",
  loadingHistory: "Loading uptime history",
  /** Shorter than the website's, which is cut off in a phone's search field. */
  loginSearchPlaceholder: "Code or message, e.g. 51900319",
  ...RETRY_MESSAGES,
  online: "Online",
  offline: "Offline",
  checked: (ago: string) => `Checked ${ago} · `,
  sourceLink: "Source: Blizzard",
  sourceLinkLabel: "Source: Blizzard's server status page",
  blizzardLink: "Blizzard's server status page",
  noServers: (region: string) => `Blizzard didn't list any servers for ${region} right now.`,
  noServersShort: (region: string) => `No servers listed for ${region}`,
} as const;

/** How often the "checked … ago" line is re-read. */
export const CHECKED_TICK_MS = 15_000;
/** How often the history's "now" moves on. */
export const HISTORY_TICK_MS = 60_000;
/** A saved answer younger than this is shown without asking again. */
export const STATUS_FRESH_SECONDS = 90;
export const TIMELINE_BAR_HEIGHT = 12;
export const STATUS_DOT_SIZE = 10;
/** The rows a loading skeleton stands in for: Blizzard's four rulesets. */
export const STATUS_SKELETON_ROWS = 4;
