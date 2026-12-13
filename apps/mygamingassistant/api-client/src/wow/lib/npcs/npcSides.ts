/**
 * Which side a quest giver or turn-in NPC serves, and picking one for a player.
 * Sides come from Classic faction data only (never from a name); Forever may differ.
 * Vendor, quest-page and world-map rows carry their own side column; the quest
 * shards don't, so theirs is looked up in `npcSides.json`.
 */
import data from "../../data/quests/classic/npcSides.json";
import { FACTION_NAME } from "../../data/factionNames";
import type { NpcSidesFile } from "../../types/npcs/npcSidesFile";
import type { Sided } from "../../types/npcs/sided";
import { FACTION, type Faction, type PlayerFaction } from "../../types/worldMap";

const file = data as NpcSidesFile;
const SIDES: readonly string[] = Object.values(FACTION);

export function toSide(value: unknown): Faction | null {
  return typeof value === "string" && SIDES.includes(value) ? (value as Faction) : null;
}

const sides = new Map<string, Faction>(
  (["npc", "object"] as const).flatMap((kind) =>
    Object.entries(file[kind]).flatMap(([side, ids]) => ids.map((id) => [`${kind}:${id}`, side as Faction] as const)),
  ),
);

export function npcSide(kind: string, id: number): Faction | null {
  return sides.get(`${kind}:${id}`) ?? null;
}

export function servesSide(npc: Sided, faction: PlayerFaction): boolean {
  return npc.side === null || npc.side === FACTION.neutral || npc.side === faction;
}

/** The first listed one this side can use; null when none can. */
export function npcFor<T extends Sided>(npcs: readonly T[], faction: PlayerFaction): T | null {
  return npcs.find((npc) => servesSide(npc, faction)) ?? null;
}

/** The one player side all of them serve; null when they don't share one. */
function onlySide(npcs: readonly Sided[]): Faction | null {
  const first = npcs[0]?.side;
  if (first !== FACTION.alliance && first !== FACTION.horde) return null;
  return npcs.every((npc) => npc.side === first) ? first : null;
}

/**
 * Who can really take a quest, by who gives it and takes it back: a player can't
 * talk to the other side's NPC, so that beats the quest's own race list. Classic
 * leaves some one-sided quests open to every race, and has a few (the warlock
 * Voidrender pairs) listed for the wrong side.
 */
export function questSideFor(side: Faction, givers: readonly Sided[], enders: readonly Sided[] = []): Faction {
  return onlySide(givers) ?? (side === FACTION.neutral ? (onlySide(enders) ?? side) : side);
}

/** Who gives a step of a quest line, where no player side is known: each side's own when they differ. */
export function stepGiverName(questId: number, first: string | null): string | null {
  const picks = file.stepGivers[String(questId)];
  if (!picks) return first;
  if (picks.length === 1) return picks[0][0];
  return picks.map(([name, side]) => `${name} (${FACTION_NAME[side as Faction]})`).join(" or ");
}
