import type { AdviceGroup } from "../../types/advisor/adviceGroup";

export const ADVISOR_PATH = "/wow-forever/advisor";

export const ADVISOR_TITLE = "Advisor";

export const ADVISOR_TAGLINE = "What your character isn't doing yet and should be: gold, quests, gear and progress.";

/** In the order the page shows them. */
export const ADVICE_GROUPS: readonly { id: AdviceGroup; title: string; note: string }[] = [
  { id: "gold", title: "Make gold", note: "Most gold first." },
  { id: "quests", title: "Quests for better gear", note: "Pre-raid items first, then the biggest gain." },
  { id: "power", title: "Get stronger", note: "Pre-raid items first, then the biggest gain." },
  { id: "recipes", title: "Recipes you are missing", note: "Pre-raid items first, then profit per craft at today's prices." },
  { id: "progress", title: "Skills and reputation", note: "" },
];

/** Words the website's Advisor page and the phone's say the same. Where a sentence has a code-styled part, it comes in pieces. */
export const ADVISOR_COPY = {
  linkTitle: "What should I be doing?",
  noCharacter: "Choose your character first: look it up by name, then pick \u201CUse for MGA's pages\u201D.",
  findCharacter: "Find my character",
  loadError: "Couldn't work out your advice. Check your connection and try again.",
  nothingToFlag: "Nothing to flag from what could be checked.",
  notChecked: "Not checked",
  freshnessLabel: "How fresh this is",
  nextStep: "Next step",
  notConfirmed: "Not confirmed for Forever",
  basedOn: "What this is based on",
  showMore: (count: number) => `Show ${count} more`,
  showFewer: "Show fewer",
  replaces: "Replaces:",
  replacesEmptySlot: (slotLabel: string) => `nothing, your ${slotLabel.toLowerCase()} slot is empty`,
  replacesStatsUnknown: "Its stats aren't in our item data, so the difference isn't known.",
  replacesSameStats: "Same stats on paper.",
} as const;

/** The upload section's words, shared by the website and the phone. */
export const ADVISOR_UPLOAD_COPY = {
  title: "Add your bags and bank",
  introBeforeReload: "Blizzard doesn't send what you carry. In the game, open your bank once, then type ",
  reload: "/reload",
  introBeforePath: " or log out. Then pick these from your game folder under ",
  folder: "WTF\\Account\\<account>\\SavedVariables\\",
  introAfterPath: ":",
  syndicatorFile: "Syndicator.lua",
  syndicatorAbout: " (from the Syndicator addon): bags, bank, mail and auctions.",
  professionsFile: "MGAProfessions.lua",
  professionsAbout: " (optional): when your craft cooldowns are ready.",
  stays: "They are read on this device and stay here. Nothing is uploaded.",
  choose: "Choose the files",
  forget: "Forget my files",
} as const;
