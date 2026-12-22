import type { RankedPoi } from "@mygamingassistant/api-client/wow/worldMap/nearest";
import type { RankedQuestGiver } from "@mygamingassistant/api-client/wow/worldMap/worldMapModel";
import type { MapListNote } from "./MapListNote";
import type { MapPagedSection } from "./MapPagedSection";

/** One row of the World Map's List tab. */
export type MapListItem =
  | ({ kind: "note" } & MapListNote)
  | { kind: "centre"; key: string; zone: string }
  | { kind: "noZone"; key: string }
  | { kind: "poi"; key: string; ranked: RankedPoi; heading?: string }
  | { kind: "none"; key: string; text: string }
  | { kind: "findFilters"; key: string }
  | { kind: "findEmpty"; key: string }
  | { kind: "questLevel"; key: string; text: string }
  | { kind: "questGiver"; key: string; giver: RankedQuestGiver }
  | { kind: "instance"; key: string; ranked: RankedPoi }
  | { kind: "searchTools"; key: string }
  | { kind: "more"; key: string; section: MapPagedSection; left: number };
