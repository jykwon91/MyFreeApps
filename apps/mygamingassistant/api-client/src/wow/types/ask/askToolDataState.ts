import type { LoadStatus } from "../loadStatus";
import type { PlayerSettings } from "../../hooks/usePlayerSettings";
import type { AskToolData } from "./askToolData";

/** `useAskToolData`: the data the tools run on, its load state, and the saved player (editable from the location chip). */
export interface AskToolDataState {
  status: LoadStatus;
  /** Null until the World Map has loaded. */
  data: AskToolData | null;
  retry: () => void;
  player: PlayerSettings;
  updatePlayer: (patch: Partial<PlayerSettings>) => void;
}
