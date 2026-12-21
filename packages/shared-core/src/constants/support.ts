/** The words on the Support page, which the website and every phone app show the same. */
export const SUPPORT_MESSAGES = {
  heading: "Please support MyFreeApps!",
  storyHeading: "The story behind these apps",
  videoTitle: "Why I built MyFreeApps",
  videoComingSoon: "Video coming soon",
  donateHeading: "Support these apps",
  donateBlurb: "Donations help cover the server and API costs that keep these apps running.",
  donateLabel: "Support on Ko-fi",
  donateNote: "Donations are handled securely by Ko-fi — you don't need an account.",
  donateComingSoon: "Donations coming soon.",
} as const;

/** The words of the running-costs card on the Support page. */
export const TRANSPARENCY_MESSAGES = {
  unavailable: "Cost and donation data is temporarily unavailable.",
  retry: "Try again",
  goalMet: "Goal met this month",
  donations: "Donations",
  serverCosts: "Server costs",
  progressLabel: "Monthly hosting cost coverage",
  runningCosts: (month: string): string => `${month} — running costs`,
  lastSynced: (ago: string): string => `Updated automatically — last synced ${ago}.`,
} as const;

/**
 * Where the Support page sends people, one value for the website and every phone app. Both are public.
 * `kofiUrl` is the operator's Ko-fi page (`https://ko-fi.com/<handle>`); `youtubeVideoId` is the
 * unlisted inspiration video. While one is empty its slot shows a "coming soon" note, and a
 * conformance test rejects a value that is not a Ko-fi page or a YouTube id. A page passes its own
 * prop to override.
 */
export const SUPPORT_LINKS = {
  kofiUrl: "https://ko-fi.com/jasonkwon",
  youtubeVideoId: "",
} as const;
