import type { Lineup } from "@mygamingassistant/api-client/types/game";
import type { UsePinsReturn } from "@/hooks/usePins";

export interface RoundModeCardWrapperProps {
  lineup: Lineup;
  isActive: boolean;
  pins: UsePinsReturn;
}
