import { WORLD_MAP_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/worldMapCopy";
import type { MapSearchView } from "@mygamingassistant/api-client/wow/worldMap/mapSearch";
import { QUEST_LOOKAHEAD_LEVELS } from "@mygamingassistant/api-client/wow/worldMap/levels";
import type { WorldMapModel } from "@mygamingassistant/api-client/wow/worldMap/worldMapModel";
import type { MapListItem } from "../types/MapListItem";
import type { MapListNote } from "../types/MapListNote";
import type { MapPagedSection } from "../types/MapPagedSection";
import type { MapListSection } from "../types/MapListSection";

interface MapListInput {
  model: WorldMapModel | null;
  level: number | null;
  /** A search's "Show all" results, listed first. */
  search: { query: string; view: MapSearchView } | null;
  notes: readonly MapListNote[];
  training: string | null;
  /** How many rows each paged section shows. */
  limits: Readonly<Record<MapPagedSection, number>>;
}

function paged<T>(items: readonly T[], section: MapPagedSection, limit: number, toItem: (item: T) => MapListItem): MapListItem[] {
  const shown = items.slice(0, limit).map(toItem);
  const left = items.length - limit;
  return left > 0 ? [...shown, { kind: "more", key: `more-${section}`, section, left }] : shown;
}

/**
 * The List tab, top to bottom: notes, a search's results, the nearest of each everyday service, Find, quest givers
 * near you and dungeons, as on the website's page. With no zone said, a prompt to say it stands in for them.
 */
export function mapListSections({ model, level, search, notes, training, limits }: MapListInput): MapListSection[] {
  const top: MapListItem[] = notes.map((note) => ({ kind: "note", ...note }));
  if (model?.usingZoneCentre) top.push({ kind: "centre", key: "centre", zone: model.zone.name });
  if (model && training) top.push({ kind: "note", key: "training", text: training, tone: "info" });
  if (!model) top.push({ kind: "noZone", key: "no-zone" });
  const sections: MapListSection[] = top.length ? [{ key: "notes", title: null, data: top }] : [];

  if (search) {
    sections.push({
      key: "search",
      title: WORLD_MAP_COPY.searchHeading(search.query),
      data: [
        { kind: "searchTools", key: "search-tools" },
        ...paged(search.view.results, "search", limits.search, (ranked) => ({ kind: "poi", key: `search-${ranked.poi.id}`, ranked })),
      ],
    });
  }
  if (!model) return sections;

  sections.push({
    key: "nearest",
    title: WORLD_MAP_COPY.nearestHeading,
    data: model.hero.map(({ filter, best }) =>
      best
        ? { kind: "poi", key: `hero-${filter.id}`, ranked: best, heading: filter.label }
        : { kind: "none", key: `hero-${filter.id}`, text: WORLD_MAP_COPY.noneNearest(filter.label) },
    ),
  });
  sections.push({
    key: "find",
    title: WORLD_MAP_COPY.findHeading,
    data: [
      { kind: "findFilters", key: "find-filters" },
      ...(model.findResults.length
        ? paged(model.findResults, "find", limits.find, (ranked) => ({ kind: "poi", key: `find-${ranked.poi.id}`, ranked }))
        : [{ kind: "findEmpty", key: "find-empty" } as const]),
    ],
  });
  sections.push({
    key: "quests",
    title: WORLD_MAP_COPY.questsHeading,
    data: [
      { kind: "questLevel", key: "quest-level", text: level === null ? WORLD_MAP_COPY.questsNoLevel : WORLD_MAP_COPY.questsAtLevel(level, QUEST_LOOKAHEAD_LEVELS) },
      ...(model.questGivers.length
        ? paged(model.questGivers, "quests", limits.quests, (giver) => ({ kind: "questGiver", key: `quest-${giver.ranked.poi.id}`, giver }))
        : [{ kind: "none", key: "quests-none", text: WORLD_MAP_COPY.questsNone } as const]),
    ],
  });
  sections.push({
    key: "instances",
    title: WORLD_MAP_COPY.instancesHeading,
    data: paged(model.instances, "instances", limits.instances, (ranked) => ({ kind: "instance", key: `instance-${ranked.poi.id}`, ranked })),
  });
  return sections;
}

