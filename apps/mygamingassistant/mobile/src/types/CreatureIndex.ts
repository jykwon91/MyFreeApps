import type { LoadStatus } from "@mygamingassistant/api-client/wow/types/loadStatus";

/** The World Map's NPC index, loaded only when something needs it. */
export interface CreatureIndex {
  /** null until it's asked for. */
  status: LoadStatus | null;
  request: () => void;
  /** Loads it again after it failed. */
  retry: () => void;
}
