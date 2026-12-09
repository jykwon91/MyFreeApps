import type { SourceCell, SpotDecoder } from "../../data/spotDecode";
import type { InstanceInfo } from "../../types/itemPages/instanceInfo";
import type { ItemQuestStart } from "../../types/itemPages/itemQuestStart";
import { ITEM_QUEST_START_KIND, type ItemQuestStartKind } from "../../types/itemPages/itemQuestStartKind";

const KINDS: readonly string[] = Object.values(ITEM_QUEST_START_KIND);

function isStartKind(value: SourceCell | undefined): value is ItemQuestStartKind {
  return KINDS.includes(String(value));
}

/**
 * A Classic quest row's `start` column
 * (`[kind, name, via, instance, area, zone, subzone, x, y]`); null for a quest a World Map giver offers.
 */
export function decodeQuestStart(
  cell: SourceCell | readonly SourceCell[] | undefined,
  instance: (id: number) => InstanceInfo | null,
  spotAt: SpotDecoder["spotAt"],
): ItemQuestStart | null {
  if (!Array.isArray(cell)) return null;
  const [kind, name, via, instanceId, area, zone, subzone, x, y] = cell as readonly SourceCell[];
  if (!isStartKind(kind)) return null;
  return {
    kind,
    name: String(name ?? ""),
    via: String(via ?? ""),
    instance: instanceId === null || instanceId === undefined ? null : instance(Number(instanceId)),
    area: String(area ?? ""),
    spot: spotAt(zone, subzone, x, y),
  };
}
