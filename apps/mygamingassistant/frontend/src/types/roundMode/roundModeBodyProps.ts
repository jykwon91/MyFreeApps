import type { Lineup } from "@mygamingassistant/api-client/types/game";
import type { UsePinsReturn } from "@/hooks/usePins";

export interface RoundModeBodyProps {
  isFetching: boolean;
  pinnedLineups: Lineup[];
  activeCardIndex: number;
  pins: UsePinsReturn;
  planModeHref: string;
}
