import { columnIndexes } from "../dungeons/columnIndexes";
import type { InstanceInfo } from "../../types/itemPages/instanceInfo";

const COLUMNS = ["instance", "name", "type", "maxLevel", "requiredLevel", "zone", "subzone", "x", "y"] as const;

interface DungeonsFile {
  columns: string[];
  rows: readonly unknown[][];
}

/** Every dungeon by id, with its door (the first entrance listed), from the World Map's dungeon data. */
export function preBisInstances(file: DungeonsFile, zoneName: (zoneId: number) => string): ReadonlyMap<number, InstanceInfo> {
  const at = columnIndexes("classicDungeons", file.columns, COLUMNS);
  const out = new Map<number, InstanceInfo>();
  for (const row of file.rows) {
    const id = Number(row[at.instance]);
    if (out.has(id)) continue;
    const zoneId = Number(row[at.zone]);
    out.set(id, {
      id,
      name: String(row[at.name]),
      kind: row[at.type] === "raid" ? "raid" : "dungeon",
      maxLevel: Number(row[at.maxLevel]),
      requiredLevel: Number(row[at.requiredLevel]),
      entrance: {
        zoneId,
        zoneName: zoneName(zoneId),
        subzone: String(row[at.subzone]),
        x: Number(row[at.x]),
        y: Number(row[at.y]),
        territory: null,
      },
    });
  }
  return out;
}
