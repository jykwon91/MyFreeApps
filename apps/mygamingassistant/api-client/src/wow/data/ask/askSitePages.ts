import { GOLD_PAGE_TITLE } from "../../../constants/goldPageTitle";
import { ASK_GUIDE_PATH } from "./askGuidePages";
import type { AskSitePage } from "../../types/ask/askSitePage";

/**
 * Pages Claude is told to point to for questions its tools can't answer
 * (the system prompt in `chat_tool_schema.py`). A mention in an answer becomes a link.
 */
export const ASK_SITE_PAGES: readonly AskSitePage[] = [
  { title: "Professions", path: ASK_GUIDE_PATH.professions, mentions: ["professions"] },
  { title: GOLD_PAGE_TITLE, path: ASK_GUIDE_PATH.gold, mentions: ["making gold"] },
  { title: "Macros", path: ASK_GUIDE_PATH.macros, mentions: ["macros"] },
  { title: "Talents", path: "/wow-forever/talents", mentions: ["talents"] },
  { title: "Auction house prices", path: ASK_GUIDE_PATH.auctionHouse, mentions: ["auction house"] },
  { title: "Raid preparation", path: "/wow-forever/raid-prep", mentions: ["attunement", "drakefire", "raid prep", "consumables"] },
  { title: "Pre-raid BiS plan", path: "/wow-forever/pre-bis", mentions: ["pre-raid", "pre-bis", "prebis", "enchants"] },
  { title: "Best gear", path: "/wow-forever/gear", mentions: ["best gear"] },
  { title: "Playstyle builds", path: "/wow-forever/builds", mentions: ["playstyle builds"] },
  { title: "Reputation rewards", path: "/wow-forever/reputation", mentions: ["reputation rewards"] },
  { title: "Advisor", path: "/wow-forever/advisor", mentions: ["advisor"] },
  { title: "Vendors", path: "/wow-forever/vendors", mentions: ["vendors"] },
];
