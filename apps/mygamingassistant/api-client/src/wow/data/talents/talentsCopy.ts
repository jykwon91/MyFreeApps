/** The talent calculator's wording, shared by the website and the phone app. */
export const TALENTS_COPY = {
  subtitle: "Plan a talent build for any level, with Forever's own talent text, and share it as a link.",
  loadError: "Couldn't load the talent trees.",
  brokenLink: "That build link doesn't work for this class, so the trees start empty.",
  /** How to spend and take back points; the Legacy planner says the same. */
  spendHint: "Click or tap a talent to add a point. Right-click, long-press or use − to take one out.",
  pickHint: "Pick a talent to see what each rank does and what it needs.",
  compareNote:
    "Blue outline: talent new in Forever, or its text changed from Classic Era. The Classic tree layout isn't shown — only what each talent says.",
  shareCopied: "Link copied — anyone who opens it sees this build.",
  footnoteSource: (apiBuild: string): string =>
    `The trees, where each talent sits, what it needs and what each rank does are the live game's, read from Blizzard's Game Data API (game build ${apiBuild}). Icons are the WoW Forever client's.`,
  footnoteChanges:
    "\"Changed in Forever\" shows what a rank did in Classic (the Classic Era client's wording with cmangos classic-db numbers) where Forever's text says something different. \"New in Forever\" marks a talent Classic has nothing like. A sentence Classic's text leaves blank is left out rather than filled in.",
  orderTitle: "Spend order",
  orderEmpty: "Spend a point to start recording the order.",
  undoLast: (talentName: string): string => `Undo last point (${talentName})`,
  resetDone: (className: string): string => `Reset your ${className} build`,
} as const;
