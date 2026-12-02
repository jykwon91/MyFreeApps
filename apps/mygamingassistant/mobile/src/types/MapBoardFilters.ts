import type { SideFilter } from "@mygamingassistant/api-client/types/sideFilter";

/** What narrows the lineups on a map. They live in the screen's address params, as on the website. */
export interface MapBoardFilters {
  side: SideFilter;
  /** The selected agent's slug; empty when none is (always empty outside Valorant). */
  agent: string;
  utilities: readonly string[];
  /** The target zone's slug, or null for every zone. */
  zone: string | null;
}
