import { PLACE_KINDS } from "@/games/wow-forever/data/builds/placeKindLabels";
import type { PlacedPick } from "@/games/wow-forever/types/builds/placedPick";
import type { PlaceGroup } from "@/games/wow-forever/types/builds/placeGroup";

const KIND_ORDER = PLACE_KINDS.map((k) => k.id);

/** Picks grouped into trips: by kind, then the places giving the most picks first. */
export function groupPlaces(picks: readonly PlacedPick[]): PlaceGroup[] {
  const groups = new Map<string, PlacedPick[]>();
  for (const pick of picks) {
    const key = `${pick.where.kind}:${pick.where.place}`;
    groups.set(key, [...(groups.get(key) ?? []), pick]);
  }
  return [...groups.values()]
    .map((list) => ({ kind: list[0].where.kind, place: list[0].where.place, picks: list }))
    .sort(
      (a, b) =>
        KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) ||
        b.picks.length - a.picks.length ||
        a.place.localeCompare(b.place),
    );
}
