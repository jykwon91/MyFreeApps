import { TERRITORY, ZONE_KIND, type Territory, type WorldZone, type ZoneKind } from "../types/worldMap";
import { faction, fail, list, num, record, str } from "./decodeValues";

/** One zone of the World Map's zones file. Its own module so a screen that needs only zones (a quest's) doesn't pull in the interiors file the full decoder reads. */
export function decodeZone(raw: unknown): WorldZone {
  const z = record(raw, "zone");
  const kind: ZoneKind | undefined = Object.values(ZONE_KIND).find((k) => k === z.kind);
  if (!kind) fail(`zone ${String(z.id)} has an unknown kind`);
  const b = list(z.bounds, "zone bounds").map((v) => num(v, "zone bound"));
  if (b.length !== 4) fail(`zone ${String(z.id)} bounds need 4 numbers`);
  const zone: WorldZone = {
    id: num(z.id, "zone id"),
    name: str(z.name, "zone name"),
    kind,
    continent: num(z.continent, "zone continent"),
    parent: num(z.parent, "zone parent"),
    bounds: [b[0], b[1], b[2], b[3]],
  };
  if (z.faction !== undefined) zone.faction = faction(z.faction, `zone ${zone.name}`);
  if (z.foreverOnly === true) zone.foreverOnly = true;
  if (z.highlight === true) zone.highlight = true;
  if (z.territory !== undefined) {
    const territory: Territory | undefined = Object.values(TERRITORY).find((t) => t === z.territory);
    if (!territory) fail(`zone ${zone.name} has an unknown territory`);
    zone.territory = territory;
  }
  if (z.levels !== undefined) {
    const levels = list(z.levels, "zone levels").map((v) => num(v, "zone level"));
    if (levels.length !== 2) fail(`zone ${zone.name} levels need 2 numbers`);
    zone.levels = [levels[0], levels[1]];
  }
  return zone;
}
