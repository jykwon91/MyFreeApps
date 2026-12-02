import type { SideFilter } from "./SideFilter";

/** What narrows the lineups on a map. The website keeps these in the address; the phone keeps them with the screen. */
export interface MapBoardFilters {
  side: SideFilter;
  /** The selected agent's slug; empty when none is (always empty outside Valorant). */
  agent: string;
  utilities: readonly string[];
  /** The target zone's slug, or null for every zone. */
  zone: string | null;
}
