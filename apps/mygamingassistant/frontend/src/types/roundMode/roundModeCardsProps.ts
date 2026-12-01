import type { Lineup } from "@mygamingassistant/api-client/types/game";
import type { UsePinsReturn } from "@/hooks/usePins";

export interface RoundModeCardsProps {
  lineups: Lineup[];
  activeCardIndex: number;
  pins: UsePinsReturn;
}
