import type { SourceCell, SpotDecoder } from "./spotDecode";
import type { InstanceInfo } from "../types/itemPages/instanceInfo";
import { INSTANCE_KIND } from "../types/itemPages/instanceKind";

/**
 * Decodes a dungeon / raid by map id against a file's instance table
 * (`[name, type, minLevel, maxLevel, requiredLevel, zone, x, y]`); null when the file has no row for it.
 */
export function createInstanceDecoder(
  instances: Readonly<Record<string, readonly SourceCell[]>>,
  spotAt: SpotDecoder["spotAt"],
): (id: number) => InstanceInfo | null {
  return (id) => {
    const row = instances[String(id)];
    if (!row) return null;
    const [name, type, , maxLevel, requiredLevel, zone, x, y] = row;
    return {
      id,
      name: String(name),
      kind: type === INSTANCE_KIND.raid ? INSTANCE_KIND.raid : INSTANCE_KIND.dungeon,
      maxLevel: Number(maxLevel),
      requiredLevel: Number(requiredLevel),
      entrance: spotAt(zone, "", x, y),
    };
  };
}
