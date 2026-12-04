/** Words the website's and the phone app's server status sections (and Ask's server status card) share. */
export const SERVER_STATUS_COPY = {
  unreachable: "Couldn't reach Blizzard's status page — the servers may still be up.",
  rulesetsLabel: "Server rulesets",
} as const;

export const UPTIME_HISTORY_COPY = {
  heading: "Uptime history",
  rangeLabel: "Time span",
  failed: "Couldn't load the uptime history.",
  empty: "Nothing recorded for this region yet. We check every 5 minutes, so the history fills in from now on.",
  footnote: (timeZone: string) =>
    `Checked every 5 minutes. Times are in your time zone (${timeZone}). Gaps mean we couldn't check, not that the realm was down.`,
} as const;

export const OUTAGE_COPY = {
  heading: "Recent outages (last 7 days)",
  listLabel: "Recent outages",
  none: "No outages recorded in the last 7 days.",
  stillDown: "still down",
  ongoing: (duration: string) => `Ongoing, ${duration}`,
  showAll: (count: number) => `Show all ${count}`,
  showFewer: "Show fewer",
} as const;

export const LOGIN_HELP_COPY = {
  heading: "Can't log in?",
  intro: "Common login and connection errors, what they mean and what to try. If the realm is down above, waiting is usually the fix.",
  searchLabel: "Search login errors",
  searchPlaceholder: "Search an error code or message, e.g. 51900319",
  noMatch: "No error matches that. Try the code without the letters, or a word from the message.",
  stepsHeading: "What to try",
} as const;
