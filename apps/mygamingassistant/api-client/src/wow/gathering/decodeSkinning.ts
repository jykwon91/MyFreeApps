import { createSpotDecoder } from "../data/spotDecode";
import type { LeatherBracket } from "../types/gathering/leatherBracket";
import type { SkinnableMob } from "../types/gathering/skinnableMob";
import type { SkinningFile } from "../types/gathering/skinningFile";
import type { ItemRef } from "../types/itemRef";

/** The generated Skinning file as typed rows; a mob row with no zone is skipped. */
export function decodeSkinning(raw: SkinningFile): { mobs: SkinnableMob[]; leather: LeatherBracket[] } {
  const { spotAt } = createSpotDecoder(raw.zones, raw.territory);
  const item = (name: unknown): ItemRef => ({ id: raw.leatherIds[String(name)] ?? 0, name: String(name) });
  const mobs = raw.mobs.flatMap((row): SkinnableMob[] => {
    const [name, minLevel, maxLevel, spawns, zoneId, subzone, x, y, leather] = row;
    const spot = spotAt(zoneId, subzone, x, y);
    if (!spot) return [];
    return [{ name: String(name), minLevel: Number(minLevel), maxLevel: Number(maxLevel), spawns: Number(spawns), spot, leather: item(leather) }];
  });
  const leather = raw.leather.map(([minLevel, maxLevel, leathers]) => ({
    minLevel: Number(minLevel),
    maxLevel: Number(maxLevel),
    leathers: (Array.isArray(leathers) ? leathers : []).map(item),
  }));
  return { mobs, leather };
}
