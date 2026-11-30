import { createInstanceDropDecoder } from "@/games/wow-forever/data/instanceDropDecode";
import { createSpotDecoder, type SourceCell } from "@/games/wow-forever/data/spotDecode";
import type { FarmDrop } from "@/games/wow-forever/types/farm/farmDrop";
import type { FarmLookup } from "@/games/wow-forever/types/farm/farmLookup";
import type { FarmMob } from "@/games/wow-forever/types/farm/farmMob";
import { FARM_MOB_KIND, type FarmMobKind } from "@/games/wow-forever/types/farm/farmMobKind";
import type { RawFarmFile } from "@/games/wow-forever/types/farm/rawFarmFile";

const KINDS: readonly string[] = Object.values(FARM_MOB_KIND);

/** A reason this build doesn't know must never read as "farm it", so it reads as a scripted mob. */
function farmKind(value: SourceCell | undefined): FarmMobKind {
  const kind = String(value ?? "");
  return KINDS.includes(kind) ? (kind as FarmMobKind) : FARM_MOB_KIND.scripted;
}

/** Decodes the generated farm drops file. */
export function createFarmLookup(raw: RawFarmFile): FarmLookup {
  const { spotAt } = createSpotDecoder(raw.zones, raw.territory);
  const instanceDrops = createInstanceDropDecoder(raw.instances ?? {}, spotAt);

  function mob(row: readonly SourceCell[]): FarmMob {
    const [name, minLevel, maxLevel, chance, zoneId, subzone, x, y, kind, spawns] = row;
    return {
      name: String(name),
      minLevel: Number(minLevel),
      maxLevel: Number(maxLevel),
      chance: Number(chance),
      spot: spotAt(zoneId, subzone, x, y),
      kind: farmKind(kind),
      spawns: Number(spawns),
    };
  }

  function drop(itemId: number): FarmDrop | null {
    const record = raw.items[String(itemId)];
    if (!record) return null;
    return {
      mobs: (record.mobs ?? []).map(mob),
      lower: record.lower ?? 0,
      outlier: record.outlier ?? false,
      others: (record.others ?? []).map(mob),
      otherCounts: record.otherCounts ?? {},
      unplaced: record.unplaced ?? 0,
      instance: instanceDrops(record.instance),
      instanceMore: record.instance?.more ?? 0,
      world: record.world ? [record.world[0], record.world[1]] : null,
    };
  }

  return { drop, continent: (zoneId) => raw.continents[String(zoneId)] ?? "" };
}
