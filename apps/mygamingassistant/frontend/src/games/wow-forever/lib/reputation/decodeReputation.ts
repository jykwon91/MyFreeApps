import { findClass, type WowClassId } from "@/games/wow-forever/data/classes";
import { ITEM_QUALITIES, type ItemQuality } from "@/games/wow-forever/data/itemSlots";
import { createSpotDecoder, type SourceCell } from "@/games/wow-forever/data/spotDecode";
import type { EarnInstance } from "@/games/wow-forever/types/reputation/earnInstance";
import type { EarnKill } from "@/games/wow-forever/types/reputation/earnKill";
import type { EarnQuest } from "@/games/wow-forever/types/reputation/earnQuest";
import type { FactionEarn } from "@/games/wow-forever/types/reputation/factionEarn";
import type { ReputationData } from "@/games/wow-forever/types/reputation/reputationData";
import type { ReputationDataFiles } from "@/games/wow-forever/types/reputation/reputationDataFiles";
import type { ReputationFaction } from "@/games/wow-forever/types/reputation/reputationFaction";
import type { ReputationReward } from "@/games/wow-forever/types/reputation/reputationReward";
import type { ReputationRewardQuest } from "@/games/wow-forever/types/reputation/reputationRewardQuest";
import type { ReputationTeaches } from "@/games/wow-forever/types/reputation/reputationTeaches";
import type { ReputationVendor } from "@/games/wow-forever/types/reputation/reputationVendor";
import { FACTION, type Faction } from "@/games/wow-forever/types/worldMap";

type Cell = SourceCell | readonly SourceCell[];
type Row = readonly SourceCell[];

/** The generator's "alliance" / "horde" / null as the map's A / H / N. */
function sideOf(value: Cell | undefined): Faction {
  if (value === "alliance") return FACTION.alliance;
  if (value === "horde") return FACTION.horde;
  return FACTION.neutral;
}

/** A vendor's or quest's "A" / "H" / "N" cell. */
function factionCell(value: SourceCell | undefined): Faction {
  return Object.values(FACTION).find((f) => f === value) ?? FACTION.neutral;
}

function numberOrNull(value: Cell | undefined): number | null {
  return typeof value === "number" ? value : null;
}

function quality(value: Cell | undefined): ItemQuality {
  return ITEM_QUALITIES[Number(value)] ?? ITEM_QUALITIES[1];
}

function classList(value: Cell | undefined): WowClassId[] | null {
  if (!Array.isArray(value)) return null;
  return value.flatMap((c) => findClass(String(c))?.id ?? []);
}

function teaches(value: Cell | undefined): ReputationTeaches | null {
  if (!Array.isArray(value)) return null;
  const [spellId, name, itemId] = value;
  return { spellId: Number(spellId), name: String(name), itemId: typeof itemId === "number" ? itemId : null };
}

/** Decodes the generated reward and Classic source files into the page's data. */
export function decodeReputation({ rewards, sources }: ReputationDataFiles): ReputationData {
  const { spotAt, zoneName } = createSpotDecoder(sources.zones, sources.territory);

  function vendor(r: Row): ReputationVendor {
    const [npcId, name, title, zoneId, subzone, x, y, faction, stock, restock] = r;
    const spot = spotAt(zoneId, subzone, x, y);
    return {
      npcId: Number(npcId),
      name: String(name),
      title: String(title ?? ""),
      spot: spot ? { zoneId: spot.zoneId, zoneName: spot.zoneName, subzone: spot.subzone, x: spot.x, y: spot.y } : null,
      instance: spot ? "" : String(subzone ?? ""),
      faction: factionCell(faction),
      stock: Number(stock),
      restockMinutes: Number(restock),
    };
  }

  function rewardQuest(r: Row): ReputationRewardQuest {
    const [id, title, level, side] = r;
    return { id: Number(id), title: String(title), level: Number(level), side: factionCell(side) };
  }

  function reward(r: readonly Cell[], classicOnly: boolean): ReputationReward {
    const [id, name, q, faction, rank, itemClass, , inventoryType, classes, side, buy, bop, skillLine, skill, teach] = r;
    const key = String(id);
    return {
      id: Number(id),
      name: String(name),
      quality: quality(q),
      factionId: Number(faction),
      rank: String(rank),
      rankIndex: rewards.ranks.indexOf(String(rank)),
      itemClass: Number(itemClass),
      inventoryType: Number(inventoryType),
      classes: classList(classes),
      side: sideOf(side),
      price: numberOrNull(buy),
      bindOnPickup: bop === true,
      skillLine: numberOrNull(skillLine),
      skill: numberOrNull(skill),
      teaches: teaches(teach),
      classicOnly,
      vendors: (sources.vendors[key] ?? []).map(vendor),
      quests: (sources.quests[key] ?? []).map(rewardQuest),
    };
  }

  function earnQuest(r: Row): EarnQuest {
    const [id, title, level, side, value] = r;
    return { id: Number(id), title: String(title), level: Number(level), side: factionCell(side), value: Number(value) };
  }

  function earnKill(r: Row): EarnKill {
    const [npcId, name, levelMin, levelMax, value, maxRank, side, zoneId, x, y] = r;
    return {
      npcId: Number(npcId),
      name: String(name),
      levelMin: Number(levelMin),
      levelMax: Number(levelMax),
      value: Number(value),
      maxRank: String(maxRank),
      side: factionCell(side),
      spot: { zoneId: Number(zoneId), zoneName: zoneName(Number(zoneId)), x: Number(x), y: Number(y) },
    };
  }

  function earnInstance(r: Row): EarnInstance {
    const [name, creatures, value, maxRank] = r;
    return { name: String(name), creatures: Number(creatures), value: Number(value), maxRank: String(maxRank) };
  }

  const factions = new Map<number, ReputationFaction>(
    Object.entries(rewards.factions).map(([id, [name, side]]) => [Number(id), { id: Number(id), name, side: sideOf(side) }]),
  );
  const earn = new Map<number, FactionEarn>(
    Object.entries(sources.earn).map(([id, e]) => [
      Number(id),
      {
        quests: e.quests.map(earnQuest),
        questCount: e.questCount,
        kills: e.kills.map(earnKill),
        killCount: e.killCount,
        instances: e.instances.map(earnInstance),
      },
    ]),
  );
  return {
    rewards: [...rewards.items.map((r) => reward(r, false)), ...sources.items.map((r) => reward(r, true))],
    factions,
    earn,
    clientBuild: rewards.clientBuild,
  };
}
