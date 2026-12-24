/**
 * The raid page's words (`/wow-forever/raids/:webId`), shared by the website and the phone app, so the two say the same.
 * Words that depend on a count or a time are built in `lib/raidLabels.ts`, `lib/raidTime.ts` and `lib/raidPageError.ts`.
 */
export const RAID_PAGE_COPY = {
  aboutHeading: "About this raid",
  signupsHeading: "Sign-ups",
  groupsHeading: "Groups",
  rolesLabel: "Roles",
  signupsClose: "Sign-ups close",
  noGroups: "Nobody is in a group yet.",
  noSignups: "No sign-ups yet — sign up from the raid's post in Discord.",
  openInDiscord: "Open in Discord",
  cancelledPrefix: "Cancelled:",
  lateWord: "late",
  lateTitle: "Late",
  queuedWord: "queued",
  refresh: "Refresh",
  refreshFailed: "Couldn't refresh:",
  retry: "Retry",
  retrying: "Retrying",
  notFoundTitle: "Raid not found",
  loadErrorTitle: "Couldn't load this raid",
  creditsPrefix: "Icons and banner art from",
  creditsMiddle: "by Lorc, Delapouite, Sbed and Zeromancer, under",
  creditsSuffix: "; recoloured and resized.",
} as const;

/** The icons' and banner art's credit links, which their licence (CC BY 3.0) asks for. */
export const RAID_CREDIT_LINKS = {
  icons: { label: "game-icons.net", url: "https://game-icons.net" },
  licence: { label: "CC BY 3.0", url: "https://creativecommons.org/licenses/by/3.0/" },
} as const;
