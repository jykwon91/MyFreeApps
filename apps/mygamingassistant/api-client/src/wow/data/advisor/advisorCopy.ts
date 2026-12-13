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
