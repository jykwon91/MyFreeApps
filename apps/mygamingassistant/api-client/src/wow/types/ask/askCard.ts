import type { AskDungeonCard } from "./askDungeonCard";
import type { AskGoldCard } from "./askGoldCard";
import type { AskItemsCard } from "./askItemsCard";
import type { AskMacrosCard } from "./askMacrosCard";
import type { AskNoResultsCard } from "./askNoResultsCard";
import type { AskNpcCard } from "./askNpcCard";
import type { AskPlacesCard } from "./askPlacesCard";
import type { AskPricesCard } from "./askPricesCard";
import type { AskProfessionCard } from "./askProfessionCard";
import type { AskRaresCard } from "./askRaresCard";
import type { AskServerStatusCard } from "./askServerStatusCard";
import type { AskWhereCard } from "./askWhereCard";

/** What a tool call shows under Claude's reply. Kept in the browser; Claude only sees the compact result. */
export type AskCard =
  | AskNpcCard
  | AskPlacesCard
  | AskItemsCard
  | AskDungeonCard
  | AskWhereCard
  | AskNoResultsCard
  | AskRaresCard
  | AskProfessionCard
  | AskGoldCard
  | AskMacrosCard
  | AskPricesCard
  | AskServerStatusCard;
