import type { ASK_CARD } from "../../data/ask/askCardKinds";
import type { AskNpcRow } from "./askNpcRow";
import type { AskOrigin } from "./askOrigin";
import type { PlayerFaction } from "../worldMap";

/** `search_npcs`: the nearest matches on a small map. */
export interface AskNpcCard {
  kind: typeof ASK_CARD.npcs;
  query: string;
  origin: AskOrigin | null;
  /** The faction the search and its routes were planned as. */
  faction: PlayerFaction;
  rows: AskNpcRow[];
  /** Every match shown on the World Map, before the cut to `rows`. */
  total: number;
  /** Your faction had none, so these are the other faction's. */
  otherFaction: boolean;
}
