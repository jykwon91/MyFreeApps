import type { Lineup } from "@mygamingassistant/api-client/types/game";
import type { UsePinsReturn } from "@/hooks/usePins";
import type { RoundModeHiddenPins } from "./roundModeHiddenPins";

export interface RoundModeBodyProps {
  isFetching: boolean;
  pinnedLineups: Lineup[];
  activeCardIndex: number;
  pins: UsePinsReturn;
  planModeHref: string;
  /** Set when the filters, not an empty pin list, are why nothing shows. */
  hiddenPins: RoundModeHiddenPins | null;
}
