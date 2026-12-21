import { TALENTS_COPY } from "../talents/talentsCopy";
import { LEGACY_UNKNOWN } from "./legacyConfig";

/** The Legacy planner's wording, shared by the website and the phone app. */
export const LEGACY_COPY = {
  subtitle:
    "Plan where a character spends its Legacy points, tick off the challenges that earn them, and see what your account's Legacy rank unlocks.",
  brokenLink: "That plan link doesn't work, so the planner starts empty.",
  loadFailed: "Couldn't load the Legacy planner.",
  plannerHeading: "Plan a character's Legacy talents",
  spendHint: TALENTS_COPY.spendHint,
  /** A tree's tab: its name and the points spent in it. */
  treeTab: (name: string, spent: number): string => `${name} (${spent})`,
  pickHint: "Pick a talent to read what it does.",
  resetDone: "Reset your Legacy plan",
  summary: {
    character: "This character",
    spent: (spent: number, cap: number): string => `${spent} of ${cap} spent`,
    left: (left: number): string => `${left} ${left === 1 ? "point" : "points"} left`,
    earnedHeading: "Challenges you've ticked (whole account)",
    earned: (earned: number): string => `${earned} ${earned === 1 ? "point" : "points"} earned`,
    earnedNone: "Tick the challenges you've done below to count them.",
    earnedSpend: (spendable: number): string => `Each character can spend up to ${spendable} of them.`,
    /** The line under the earned points: what a character can spend of them, or how to start counting. */
    earnedNote: (earned: number, cap: number): string =>
      earned > 0 ? LEGACY_COPY.summary.earnedSpend(Math.min(earned, cap)) : LEGACY_COPY.summary.earnedNone,
    rank: "Account rank",
    firstReward: (rank: number): string => `First reward at rank ${rank}`,
    noRewards: "No rewards in the game files",
    /** The rank's line: the first reward's rank, or that the game files have none. */
    firstRewardLine: (rank: number | null): string => (rank !== null ? LEGACY_COPY.summary.firstReward(rank) : LEGACY_COPY.summary.noRewards),
    howRankGoesUp: `How it goes up: ${LEGACY_UNKNOWN.rankEarned}`,
    accountWide: (cap: number): string =>
      `Points are account-wide: every non-Hardcore character on the account shares the points your challenges earn. Spending is per character — each one picks its own talents, up to ${cap} points.`,
  },
  note: {
    summary: "Where this comes from",
    filesBefore: "The trees, talents, point cap, challenges and rank rewards are read from the WoW Forever game files",
    filesAfter: ". A talent's text is the one value the game files hold.",
    perRank: "How a talent grows with each rank: ",
    linkRule: "Whether a linked talent needs the one before it filled first: ",
    linkRuleAfter: " — the planner draws the links but doesn't enforce them.",
    rankEarned: "How your account's Legacy rank goes up: ",
  },
  challenges: {
    heading: "Challenges that earn points",
    clear: "Clear ticks",
    introBefore: "Each challenge earns its points once for the whole account. Tick the ones you've done: ",
    introAfter: ". Ticks are saved in this browser only.",
    points: (points: number): string => `+${points} ${points === 1 ? "point" : "points"}`,
  },
  rewards: {
    heading: "Account rank rewards",
    rank: (rank: number): string => `Rank ${rank}`,
    intro: (rankMax: number): string => `Your account's Legacy rank goes up to ${rankMax}. How it goes up: ${LEGACY_UNKNOWN.rankEarned}`,
  },
  /** A placeholder node's rank badge, in place of "rank/max". */
  placeholderCounter: "?",
  details: {
    /** Between the facts under a talent's name. */
    separator: " · ",
    comingLater: "Coming in a future update",
    textMissing: "The game files' text for this talent couldn't be read.",
    opensAfter: (gate: number, treeName: string): string => `opens after ${gate} points in ${treeName}`,
    perRank: `The game files give one value for this talent. How it grows with each rank: ${LEGACY_UNKNOWN.perRank}`,
  },
} as const;
